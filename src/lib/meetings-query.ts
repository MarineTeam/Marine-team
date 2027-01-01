import { Prisma, type MeetingPresence, type MotionKind, type MotionThreshold, type User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { fromIsoDate, toIsoDate, type IsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { eventWhen } from "@/lib/events";
import {
  checkBallot,
  checkRoomCounts,
  draftMinutes,
  electionResult,
  noticeGiven,
  proxyVerdict,
  quorumState,
  representedByProxy,
  resolutionResult,
  resultLine,
  tallyAnswers,
  voteVerdict,
  type Counts,
  type ElectionResult,
  type Paper,
  type ResolutionResult,
} from "@/lib/meetings";
import { rollAt } from "@/lib/membership";
import { allEvents } from "@/lib/membership-query";
import { hasCapability } from "@/lib/permissions";
import { notifySubscribers } from "@/lib/push";
import { uniqueSlug } from "@/lib/slug";

/**
 * Members' meetings against the database. The rules, and the reasons for
 * them, are in lib/meetings.ts. Two things here are load-bearing:
 *
 *   - `castVote` writes the fact of a vote and one more on the answer's
 *     running count in the same transaction, and nothing else. Don't add a
 *     timestamp, a log line or an audit entry that carries the answer.
 *   - Nobody is shown an online count until the motion closes, the chair
 *     included: a count watched while one person votes is that person's vote.
 */

export async function runsMeetings(user: User | null): Promise<boolean> {
  return user ? hasCapability(user, "run_meetings") : false;
}

export type RollMember = {
  personId: string;
  name: string;
  userId: string | null;
  householdName: string | null;
};

/** The membership roll on a day, with the account behind each name where there is one. */
export async function rollOn(date: IsoDate): Promise<RollMember[]> {
  const [events, people] = await Promise.all([
    allEvents(),
    prisma.person.findMany({
      where: { deletedAt: null },
      select: { id: true, displayName: true, userId: true, household: { select: { name: true } } },
    }),
  ]);
  const byId = new Map(people.map((person) => [person.id, person]));
  return rollAt(events, date)
    .flatMap((entry) => {
      const person = byId.get(entry.personId);
      return person
        ? [
            {
              personId: person.id,
              name: person.displayName,
              userId: person.userId,
              householdName: person.household?.name ?? null,
            },
          ]
        : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function personIdOf(userId: string): Promise<string | null> {
  const person = await prisma.person.findFirst({ where: { userId, deletedAt: null }, select: { id: true } });
  return person?.id ?? null;
}

function whenOf(startsAt: Date): string {
  return eventWhen({ startsAt, endsAt: null, allDay: false });
}

function papersOf(value: Prisma.JsonValue | null): Paper[] {
  return Array.isArray(value)
    ? value.flatMap((item) =>
        item && typeof item === "object" && "title" in item && "url" in item
          ? [{ title: String(item.title), url: String(item.url) }]
          : [],
      )
    : [];
}

function resultOf(value: Prisma.JsonValue | null): ResolutionResult | ElectionResult | null {
  return value && typeof value === "object" && !Array.isArray(value) && "kind" in value
    ? (value as unknown as ResolutionResult | ElectionResult)
    : null;
}

/** Who is present, who sent apologies, and the proxies, for a meeting. */
async function registerOf(meetingId: string) {
  const [attendance, proxies] = await Promise.all([
    prisma.meetingAttendance.findMany({ where: { meetingId }, select: { personId: true, status: true } }),
    prisma.meetingProxy.findMany({ where: { meetingId }, select: { grantorId: true, holderId: true } }),
  ]);
  const status = new Map(attendance.map((row) => [row.personId, row.status]));
  const present = new Set(attendance.filter((row) => row.status === "PRESENT").map((row) => row.personId));
  return { status, present, proxies };
}

function quorumOf(
  meeting: { quorumPercent: number; quorumMinimum: number; proxiesCount: boolean },
  rollSize: number,
  present: ReadonlySet<string>,
  proxies: readonly { grantorId: string; holderId: string }[],
) {
  return quorumState({
    rollSize,
    present: present.size,
    representedByProxy: representedByProxy(proxies, present),
    percent: meeting.quorumPercent,
    minimum: meeting.quorumMinimum,
    proxiesCount: meeting.proxiesCount,
  });
}

// ------------------------------------------------------------ members --

/** The meetings a member can see: those whose roll they're on, once notice has gone. */
export async function meetingsFor(user: User) {
  const [personId, runner, meetings, events] = await Promise.all([
    personIdOf(user.id),
    runsMeetings(user),
    prisma.meeting.findMany({
      where: { noticeSentAt: { not: null } },
      select: { slug: true, title: true, startsAt: true, place: true, rollDate: true, minutesPublishedAt: true },
      orderBy: { startsAt: "desc" },
    }),
    allEvents(),
  ]);
  const now = Date.now();
  return meetings
    .filter(
      (meeting) =>
        runner ||
        (personId !== null && rollAt(events, toIsoDate(meeting.rollDate)).some((entry) => entry.personId === personId)),
    )
    .map((meeting) => ({
      slug: meeting.slug,
      title: meeting.title,
      when: whenOf(meeting.startsAt),
      place: meeting.place,
      upcoming: meeting.startsAt.getTime() > now,
      hasMinutes: meeting.minutesPublishedAt !== null,
    }));
}

/**
 * One meeting, as a member sees it — or null when they may not: notice not
 * yet sent, or not on its roll and not somebody who runs meetings.
 */
export async function meetingPage(slug: string, user: User) {
  const meeting = await prisma.meeting.findUnique({
    where: { slug },
    include: { motions: { where: { status: { not: "DRAFT" } }, orderBy: [{ position: "asc" }, { id: "asc" }] } },
  });
  if (!meeting || !meeting.noticeSentAt) return null;

  const [personId, runner, roll, register] = await Promise.all([
    personIdOf(user.id),
    runsMeetings(user),
    rollOn(toIsoDate(meeting.rollDate)),
    registerOf(meeting.id),
  ]);
  const onRoll = personId !== null && roll.some((member) => member.personId === personId);
  if (!onRoll && !runner) return null;

  const names = new Map(roll.map((member) => [member.personId, member.name]));
  const started = meeting.startsAt.getTime() <= Date.now();
  const given = personId ? register.proxies.find((proxy) => proxy.grantorId === personId) : undefined;
  const held = personId ? register.proxies.filter((proxy) => proxy.holderId === personId) : [];

  const votedOn = onRoll
    ? await prisma.ballotCast.findMany({
        where: {
          motionId: { in: meeting.motions.map((motion) => motion.id) },
          personId: { in: [personId!, ...held.map((proxy) => proxy.grantorId)] },
        },
        select: { motionId: true, personId: true },
      })
    : [];
  const cast = new Set(votedOn.map((row) => `${row.motionId}:${row.personId}`));

  return {
    meeting: {
      slug: meeting.slug,
      title: meeting.title,
      when: whenOf(meeting.startsAt),
      place: meeting.place,
      agenda: meeting.agenda,
      papers: papersOf(meeting.papers),
      maxProxies: meeting.maxProxies,
      minutes: meeting.minutesPublishedAt ? meeting.minutes : null,
    },
    started,
    onRoll,
    runner,
    me: onRoll
      ? {
          personId: personId!,
          status: register.status.get(personId!) ?? null,
          proxyGivenTo: given ? (names.get(given.holderId) ?? "a member") : null,
          proxiesHeld: held.map((proxy) => ({
            personId: proxy.grantorId,
            name: names.get(proxy.grantorId) ?? "A member",
            present: register.present.has(proxy.grantorId),
          })),
        }
      : null,
    // Who a proxy could go to. Only while one can be given.
    choices:
      onRoll && !started && meeting.maxProxies > 0
        ? roll.filter((member) => member.personId !== personId).map(({ personId, name }) => ({ personId, name }))
        : [],
    motions: meeting.motions.map((motion) => {
      const result = resultOf(motion.result);
      return {
        id: motion.id,
        title: motion.title,
        text: motion.text,
        kind: motion.kind,
        candidates: motion.candidates,
        seats: motion.seats,
        threshold: motion.threshold,
        status: motion.status,
        result,
        line: result ? resultLine(result) : null,
        voted: onRoll ? cast.has(`${motion.id}:${personId}`) : false,
        forOthers: held.map((proxy) => ({
          personId: proxy.grantorId,
          name: names.get(proxy.grantorId) ?? "A member",
          voted: cast.has(`${motion.id}:${proxy.grantorId}`),
          present: register.present.has(proxy.grantorId),
        })),
      };
    }),
  };
}

/** A member's own meeting and place on its roll, or the reason they can't act on it. */
async function memberContext(slug: string, user: User) {
  const meeting = await prisma.meeting.findUnique({ where: { slug } });
  if (!meeting || !meeting.noticeSentAt) throw new ApiError(404, "not_found", "There's no such meeting.");
  const [personId, roll] = await Promise.all([personIdOf(user.id), rollOn(toIsoDate(meeting.rollDate))]);
  const eligible = new Set(roll.map((member) => member.personId));
  return { meeting, personId, eligible, onRoll: personId !== null && eligible.has(personId) };
}

export async function sendApologies(slug: string, user: User, sending: boolean) {
  const { meeting, personId, onRoll } = await memberContext(slug, user);
  if (!onRoll || !personId) throw new ApiError(403, "not_on_roll", "You weren't on the membership roll for this meeting.");
  if (meeting.startsAt.getTime() <= Date.now()) {
    throw new ApiError(409, "started", "The meeting has started — tell whoever is keeping the register.");
  }
  if (sending) {
    await prisma.meetingAttendance.upsert({
      where: { meetingId_personId: { meetingId: meeting.id, personId } },
      create: { meetingId: meeting.id, personId, status: "APOLOGIES", recordedBy: "self" },
      update: { status: "APOLOGIES", recordedBy: "self" },
    });
  } else {
    await prisma.meetingAttendance.deleteMany({ where: { meetingId: meeting.id, personId, status: "APOLOGIES" } });
  }
}

/** Give a proxy, replacing any given before; or, with `holderId` null, take it back. */
export async function setProxy(
  meeting: { id: string; startsAt: Date; maxProxies: number },
  eligible: ReadonlySet<string>,
  grantorId: string,
  holderId: string | null,
) {
  if (holderId === null) {
    if (meeting.startsAt.getTime() <= Date.now()) {
      throw new ApiError(409, "started", "The meeting has started. Proxies are settled beforehand.");
    }
    await prisma.meetingProxy.deleteMany({ where: { meetingId: meeting.id, grantorId } });
    return;
  }
  await prisma.$transaction(async (tx) => {
    // Serialise proxies for this meeting, so two people can't both become a
    // holder's last allowed proxy at once.
    await tx.$queryRaw`SELECT "id" FROM "Meeting" WHERE "id" = ${meeting.id} FOR UPDATE`;
    const [holderHasGiven, holderHolds, grantorHolds] = await Promise.all([
      tx.meetingProxy.count({ where: { meetingId: meeting.id, grantorId: holderId } }),
      tx.meetingProxy.count({ where: { meetingId: meeting.id, holderId, grantorId: { not: grantorId } } }),
      tx.meetingProxy.count({ where: { meetingId: meeting.id, holderId: grantorId } }),
    ]);
    if (grantorHolds > 0) {
      throw new ApiError(409, "holds_proxies", "You're holding proxies for others, so you can't give yours away.");
    }
    const verdict = proxyVerdict({
      maxProxies: meeting.maxProxies,
      grantorId,
      holderId,
      grantorEligible: eligible.has(grantorId),
      holderEligible: eligible.has(holderId),
      holderHasGiven: holderHasGiven > 0,
      holderHolds,
      started: meeting.startsAt.getTime() <= Date.now(),
    });
    if (!verdict.ok) throw new ApiError(409, "proxy_refused", verdict.message);
    await tx.meetingProxy.upsert({
      where: { meetingId_grantorId: { meetingId: meeting.id, grantorId } },
      create: { meetingId: meeting.id, grantorId, holderId },
      update: { holderId },
    });
  });
}

export async function memberProxy(slug: string, user: User, holderId: string | null) {
  const { meeting, personId, eligible, onRoll } = await memberContext(slug, user);
  if (!onRoll || !personId) throw new ApiError(403, "not_on_roll", "You weren't on the membership roll for this meeting.");
  await setProxy(meeting, eligible, personId, holderId);
}

/**
 * Cast a vote — a member's own, or, with `forPersonId`, one for a member whose
 * proxy they hold. Writes that it was cast and adds one to each chosen
 * answer's count, in one transaction; never which answer belonged to whom.
 * Voting counts the voter as present.
 */
export async function castVote(
  slug: string,
  motionId: string,
  user: User,
  answers: readonly string[],
  forPersonId: string | null,
) {
  const { meeting, personId, eligible, onRoll } = await memberContext(slug, user);
  const motion = await prisma.motion.findFirst({ where: { id: motionId, meetingId: meeting.id } });
  if (!motion) throw new ApiError(404, "not_found", "There's no such motion.");

  const ballot = checkBallot(motion, answers);
  if (!ballot.ok) throw new ApiError(400, "bad_ballot", ballot.message);

  const voteFor = forPersonId ?? personId;
  let forGrantor: { holdsProxy: boolean; grantorPresent: boolean } | null = null;
  if (forPersonId && personId) {
    const [proxy, attendance] = await Promise.all([
      prisma.meetingProxy.findFirst({ where: { meetingId: meeting.id, grantorId: forPersonId, holderId: personId } }),
      prisma.meetingAttendance.findUnique({
        where: { meetingId_personId: { meetingId: meeting.id, personId: forPersonId } },
      }),
    ]);
    forGrantor = {
      holdsProxy: proxy !== null && eligible.has(forPersonId),
      grantorPresent: attendance?.status === "PRESENT",
    };
  }

  const verdict = voteVerdict({
    noticeSent: meeting.noticeSentAt !== null,
    motionOpen: motion.status === "OPEN",
    voterEligible: onRoll,
    forGrantor,
  });
  if (!verdict.ok || !personId || !voteFor) {
    throw new ApiError(onRoll ? 409 : 403, onRoll ? "vote_refused" : "not_on_roll", verdict.ok ? "You can't vote on this." : verdict.message);
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Shared lock: votes go in side by side, but closing the vote (which
      // takes this row FOR UPDATE) waits for them, and none lands after it.
      const [row] = await tx.$queryRaw<{ status: string }[]>`
        SELECT "status"::text AS "status" FROM "Motion" WHERE "id" = ${motion.id} FOR SHARE`;
      if (row?.status !== "OPEN") throw new ApiError(409, "vote_refused", "Voting on this has closed.");
      await tx.ballotCast.create({ data: { motionId: motion.id, personId: voteFor, byProxy: forPersonId !== null } });
      await tx.motionTally.updateMany({
        where: { motionId: motion.id, answer: { in: ballot.answers } },
        data: { count: { increment: 1 } },
      });
      await tx.meetingAttendance.upsert({
        where: { meetingId_personId: { meetingId: meeting.id, personId } },
        create: { meetingId: meeting.id, personId, status: "PRESENT", recordedBy: "self" },
        update: { status: "PRESENT" },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ApiError(
        409,
        "already_voted",
        forPersonId ? "A vote has already been cast for them." : "You've already voted on this.",
      );
    }
    throw error;
  }
}

// -------------------------------------------------------------- admin --

export async function listMeetingsForAdmin() {
  const meetings = await prisma.meeting.findMany({
    orderBy: { startsAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      startsAt: true,
      noticeSentAt: true,
      minutesPublishedAt: true,
      _count: { select: { motions: true } },
    },
  });
  return meetings.map((meeting) => ({
    id: meeting.id,
    slug: meeting.slug,
    title: meeting.title,
    when: whenOf(meeting.startsAt),
    noticeSent: meeting.noticeSentAt !== null,
    minutesPublished: meeting.minutesPublishedAt !== null,
    motions: meeting._count.motions,
  }));
}

export async function createMeeting(input: { title: string; startsAt: Date; rollDate: IsoDate; createdByEmail: string }) {
  const taken = await prisma.meeting.findMany({ select: { slug: true } });
  return prisma.meeting.create({
    data: {
      slug: uniqueSlug(input.title, taken.map((row) => row.slug), "meeting"),
      title: input.title,
      startsAt: input.startsAt,
      rollDate: fromIsoDate(input.rollDate),
      createdByEmail: input.createdByEmail,
    },
    select: { id: true, slug: true },
  });
}

/** Everything the secretary's page needs. */
export async function meetingForAdmin(id: string) {
  const meeting = await prisma.meeting.findUnique({
    where: { id },
    include: {
      motions: {
        orderBy: [{ position: "asc" }, { id: "asc" }],
        include: { _count: { select: { ballots: true } }, ballots: { where: { byProxy: true }, select: { id: true } } },
      },
    },
  });
  if (!meeting) return null;
  const rollDate = toIsoDate(meeting.rollDate);
  const [roll, register] = await Promise.all([rollOn(rollDate), registerOf(meeting.id)]);
  const names = new Map(roll.map((member) => [member.personId, member.name]));
  const holderOf = new Map(register.proxies.map((proxy) => [proxy.grantorId, proxy.holderId]));
  const quorum = quorumOf(meeting, roll.length, register.present, register.proxies);

  return {
    meeting: {
      id: meeting.id,
      slug: meeting.slug,
      title: meeting.title,
      startsAt: meeting.startsAt.toISOString(),
      when: whenOf(meeting.startsAt),
      place: meeting.place ?? "",
      agenda: meeting.agenda ?? "",
      papers: papersOf(meeting.papers),
      rollDate,
      quorumPercent: meeting.quorumPercent,
      quorumMinimum: meeting.quorumMinimum,
      proxiesCount: meeting.proxiesCount,
      maxProxies: meeting.maxProxies,
      noticeDays: meeting.noticeDays,
      noticeSentAt: meeting.noticeSentAt?.toISOString() ?? null,
      minutes: meeting.minutes ?? "",
      minutesPublishedAt: meeting.minutesPublishedAt?.toISOString() ?? null,
    },
    notice: noticeGiven(meeting.noticeSentAt, meeting.startsAt, meeting.noticeDays),
    started: meeting.startsAt.getTime() <= Date.now(),
    /** Whole days from now until the meeting, for the notice warning. */
    daysAway: Math.floor((meeting.startsAt.getTime() - Date.now()) / 86_400_000),
    quorum,
    present: register.present.size,
    roll: roll.map((member) => ({
      personId: member.personId,
      name: member.name,
      householdName: member.householdName,
      hasAccount: member.userId !== null,
      status: register.status.get(member.personId) ?? null,
      proxyHolder: holderOf.has(member.personId) ? (names.get(holderOf.get(member.personId)!) ?? "a member") : null,
      holdsFor: register.proxies
        .filter((proxy) => proxy.holderId === member.personId)
        .map((proxy) => names.get(proxy.grantorId) ?? "a member"),
    })),
    motions: meeting.motions.map((motion) => {
      const result = resultOf(motion.result);
      return {
        id: motion.id,
        title: motion.title,
        text: motion.text ?? "",
        kind: motion.kind,
        candidates: motion.candidates,
        seats: motion.seats,
        threshold: motion.threshold,
        status: motion.status,
        answers: tallyAnswers(motion),
        // How many have voted online, never how: see the note at the top.
        votesCast: motion._count.ballots,
        byProxy: motion.ballots.length,
        result,
        line: result ? resultLine(result) : null,
      };
    }),
  };
}

export type MeetingUpdate = {
  title?: string;
  startsAt?: Date;
  place?: string | null;
  agenda?: string | null;
  papers?: Paper[];
  rollDate?: IsoDate;
  quorumPercent?: number;
  quorumMinimum?: number;
  proxiesCount?: boolean;
  maxProxies?: number;
  noticeDays?: number;
  minutes?: string | null;
  publishMinutes?: boolean;
};

export async function updateMeeting(id: string, update: MeetingUpdate) {
  const meeting = await prisma.meeting.findUnique({ where: { id } });
  if (!meeting) throw new ApiError(404, "not_found", "There's no such meeting.");
  if (meeting.noticeSentAt && update.rollDate && update.rollDate !== toIsoDate(meeting.rollDate)) {
    throw new ApiError(409, "roll_fixed", "The notice has gone, so the roll date is fixed.");
  }
  if (update.publishMinutes && !(update.minutes ?? meeting.minutes)?.trim()) {
    throw new ApiError(400, "no_minutes", "Write the minutes before publishing them.");
  }
  return prisma.meeting.update({
    where: { id },
    data: {
      title: update.title,
      startsAt: update.startsAt,
      place: update.place,
      agenda: update.agenda,
      papers: update.papers === undefined ? undefined : (update.papers as unknown as Prisma.InputJsonValue),
      rollDate: update.rollDate ? fromIsoDate(update.rollDate) : undefined,
      quorumPercent: update.quorumPercent,
      quorumMinimum: update.quorumMinimum,
      proxiesCount: update.proxiesCount,
      maxProxies: update.maxProxies,
      noticeDays: update.noticeDays,
      minutes: update.minutes,
      minutesPublishedAt:
        update.publishMinutes === undefined ? undefined : update.publishMinutes ? (meeting.minutesPublishedAt ?? new Date()) : null,
    },
    select: { id: true, title: true },
  });
}

/**
 * Send the notice to everybody on the roll with an account, and fix the roll
 * date. Returns who couldn't be reached here, so the secretary can post or
 * hand them theirs. Sending twice is refused rather than notifying twice.
 */
export async function sendNotice(id: string) {
  const claimed = await prisma.meeting.updateMany({ where: { id, noticeSentAt: null }, data: { noticeSentAt: new Date() } });
  if (claimed.count === 0) {
    const exists = await prisma.meeting.findUnique({ where: { id }, select: { id: true } });
    throw exists
      ? new ApiError(409, "notice_sent", "The notice has already gone.")
      : new ApiError(404, "not_found", "There's no such meeting.");
  }
  const meeting = await prisma.meeting.findUniqueOrThrow({ where: { id } });
  const roll = await rollOn(toIsoDate(meeting.rollDate));
  const userIds = roll.flatMap((member) => (member.userId ? [member.userId] : []));
  await notifySubscribers(
    {
      title: `Notice of meeting: ${meeting.title}`,
      body: `${whenOf(meeting.startsAt)}${meeting.place ? `, ${meeting.place}` : ""}. The agenda and papers are on the meeting's page.`,
      url: `/meetings/${meeting.slug}`,
    },
    userIds,
  );
  return {
    notified: userIds.length,
    withoutAccount: roll.filter((member) => !member.userId).map(({ name, householdName }) => ({ name, householdName })),
  };
}

async function adminMeeting(id: string) {
  const meeting = await prisma.meeting.findUnique({ where: { id } });
  if (!meeting) throw new ApiError(404, "not_found", "There's no such meeting.");
  return meeting;
}

/** Mark somebody present, with apologies, or neither. Only people on the roll. */
export async function setAttendance(id: string, personId: string, status: MeetingPresence | null, by: string) {
  const meeting = await adminMeeting(id);
  const roll = await rollOn(toIsoDate(meeting.rollDate));
  if (!roll.some((member) => member.personId === personId)) {
    throw new ApiError(400, "not_on_roll", "They weren't on the roll for this meeting.");
  }
  if (status === null) {
    await prisma.meetingAttendance.deleteMany({ where: { meetingId: id, personId } });
    return;
  }
  await prisma.meetingAttendance.upsert({
    where: { meetingId_personId: { meetingId: id, personId } },
    create: { meetingId: id, personId, status, recordedBy: by },
    update: { status, recordedBy: by },
  });
}

/** A proxy handed in on paper, recorded by the secretary under the same rules. */
export async function recordProxy(id: string, grantorId: string, holderId: string | null) {
  const meeting = await adminMeeting(id);
  const roll = await rollOn(toIsoDate(meeting.rollDate));
  await setProxy(meeting, new Set(roll.map((member) => member.personId)), grantorId, holderId);
}

export type MotionInput = {
  title: string;
  text: string | null;
  kind: MotionKind;
  candidates: string[];
  seats: number;
  threshold: MotionThreshold;
};

function checkMotion(input: MotionInput) {
  if (input.kind === "ELECTION") {
    if (input.candidates.length === 0) throw new ApiError(400, "no_candidates", "Name at least one candidate.");
    if (input.seats < 1 || input.seats > input.candidates.length) {
      throw new ApiError(400, "bad_seats", "There can't be more places than candidates.");
    }
  }
}

export async function addMotion(id: string, input: MotionInput) {
  await adminMeeting(id);
  checkMotion(input);
  const last = await prisma.motion.findFirst({ where: { meetingId: id }, orderBy: { position: "desc" }, select: { position: true } });
  return prisma.motion.create({
    data: {
      meetingId: id,
      position: (last?.position ?? -1) + 1,
      ...input,
      candidates: input.kind === "ELECTION" ? input.candidates : [],
      seats: input.kind === "ELECTION" ? input.seats : 1,
    },
    select: { id: true },
  });
}

async function draftMotion(id: string, motionId: string) {
  const motion = await prisma.motion.findFirst({ where: { id: motionId, meetingId: id } });
  if (!motion) throw new ApiError(404, "not_found", "There's no such motion.");
  return motion;
}

export async function editMotion(id: string, motionId: string, input: MotionInput) {
  const motion = await draftMotion(id, motionId);
  if (motion.status !== "DRAFT") throw new ApiError(409, "not_draft", "Voting has opened on this, so it can't be changed.");
  checkMotion(input);
  await prisma.motion.update({
    where: { id: motionId },
    data: {
      ...input,
      candidates: input.kind === "ELECTION" ? input.candidates : [],
      seats: input.kind === "ELECTION" ? input.seats : 1,
    },
  });
}

export async function deleteMotion(id: string, motionId: string) {
  const motion = await draftMotion(id, motionId);
  if (motion.status !== "DRAFT") {
    throw new ApiError(409, "not_draft", "Votes have been cast on this, so it stays in the record.");
  }
  await prisma.motion.delete({ where: { id: motionId } });
}

/**
 * Open voting. The meeting must have started and, unless the chair says
 * otherwise, be quorate — a constitution may let a meeting carry on without a
 * quorum for some business, which is the chair's call, not the app's.
 */
export async function openMotion(id: string, motionId: string, overrideQuorum: boolean) {
  const meeting = await adminMeeting(id);
  const motion = await draftMotion(id, motionId);
  if (motion.status !== "DRAFT") throw new ApiError(409, "not_draft", "Voting on this has already opened.");
  if (!meeting.noticeSentAt) throw new ApiError(409, "no_notice", "Send the notice first.");
  if (meeting.startsAt.getTime() > Date.now()) throw new ApiError(409, "not_started", "The meeting hasn't started yet.");
  if (!overrideQuorum) {
    const [roll, register] = await Promise.all([rollOn(toIsoDate(meeting.rollDate)), registerOf(id)]);
    const quorum = quorumOf(meeting, roll.length, register.present, register.proxies);
    if (!quorum.met) {
      throw new ApiError(409, "not_quorate", `The meeting isn't quorate: ${quorum.counted} counted, ${quorum.needed} needed.`, quorum);
    }
  }
  await prisma.$transaction([
    prisma.motionTally.createMany({
      data: tallyAnswers(motion).map((answer) => ({ motionId, answer })),
      skipDuplicates: true,
    }),
    prisma.motion.updateMany({ where: { id: motionId, status: "DRAFT" }, data: { status: "OPEN", openedAt: new Date() } }),
  ]);
}

/**
 * Close voting: add the hands counted in the room to the online counts, work
 * the result out once, and keep it.
 */
export async function closeMotion(id: string, motionId: string, room: Record<string, unknown>) {
  const motion = await draftMotion(id, motionId);
  const roomCounts = checkRoomCounts(motion, room);
  if (!roomCounts.ok) throw new ApiError(400, "bad_counts", roomCounts.message);
  return prisma.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ status: string }[]>`
      SELECT "status"::text AS "status" FROM "Motion" WHERE "id" = ${motionId} FOR UPDATE`;
    if (row?.status !== "OPEN") throw new ApiError(409, "not_open", "Voting on this isn't open.");
    const tallies = await tx.motionTally.findMany({ where: { motionId } });
    const online: Counts = Object.fromEntries(tallies.filter((tally) => tally.count > 0).map((tally) => [tally.answer, tally.count]));
    const result =
      motion.kind === "RESOLUTION"
        ? resolutionResult(online, roomCounts.counts, motion.threshold)
        : electionResult(motion.candidates, motion.seats, online, roomCounts.counts);
    await tx.motion.update({
      where: { id: motionId },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        roomCounts: roomCounts.counts,
        result: result as unknown as Prisma.InputJsonValue,
      },
    });
    return { line: resultLine(result) };
  });
}

/** The secretary's starting point for the minutes. */
export async function minutesDraft(id: string) {
  const data = await meetingForAdmin(id);
  if (!data) throw new ApiError(404, "not_found", "There's no such meeting.");
  return draftMinutes({
    title: data.meeting.title,
    when: data.meeting.when,
    place: data.meeting.place || null,
    present: data.present,
    byProxy: data.quorum.counted - data.present,
    apologies: data.roll.filter((member) => member.status === "APOLOGIES").map((member) => member.name),
    quorum: data.quorum,
    motions: data.motions.map((motion) => ({ title: motion.title, line: motion.line })),
  });
}

export async function deleteMeeting(id: string) {
  const meeting = await adminMeeting(id);
  const voted = await prisma.motion.count({ where: { meetingId: id, status: { not: "DRAFT" } } });
  if (voted > 0) {
    throw new ApiError(409, "has_votes", "Votes have been taken at this meeting, so it stays in the record.");
  }
  await prisma.meeting.delete({ where: { id } });
  return meeting;
}

/** For a member's data download: meetings they were at, proxies, and which motions they voted on — never how. */
export async function meetingsExport(userId: string) {
  const personId = await personIdOf(userId);
  if (!personId) return [];
  const [attendance, given, held, ballots] = await Promise.all([
    prisma.meetingAttendance.findMany({ where: { personId }, select: { status: true, meeting: { select: { title: true, startsAt: true } } } }),
    prisma.meetingProxy.findMany({ where: { grantorId: personId }, select: { meeting: { select: { title: true } }, holder: { select: { displayName: true } } } }),
    prisma.meetingProxy.findMany({ where: { holderId: personId }, select: { meeting: { select: { title: true } }, grantor: { select: { displayName: true } } } }),
    prisma.ballotCast.findMany({ where: { personId }, select: { byProxy: true, motion: { select: { title: true, meeting: { select: { title: true } } } } } }),
  ]);
  return [
    ...attendance.map((row) => ({ meeting: row.meeting.title, startsAt: row.meeting.startsAt.toISOString(), record: row.status === "PRESENT" ? "present" : "apologies" })),
    ...given.map((row) => ({ meeting: row.meeting.title, record: `proxy given to ${row.holder.displayName}` })),
    ...held.map((row) => ({ meeting: row.meeting.title, record: `proxy held for ${row.grantor.displayName}` })),
    ...ballots.map((row) => ({
      meeting: row.motion.meeting.title,
      record: `voted on "${row.motion.title}"${row.byProxy ? " by proxy" : ""}`,
    })),
  ];
}
