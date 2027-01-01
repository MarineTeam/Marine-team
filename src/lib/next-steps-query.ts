import { Prisma, type NextStepCheck, type User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { fromIsoDate, toIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { createFollowUp } from "@/lib/follow-ups-query";
import { rollAt } from "@/lib/membership";
import { allEvents } from "@/lib/membership-query";
import { isPlausibleName, normalizeName, toDisplayName } from "@/lib/names";
import {
  autoTicks,
  checkLabel,
  funnel,
  MAX_STEPS,
  progressOf,
  stallOf,
  stallPrompt,
  type Evidence,
} from "@/lib/next-steps";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * Next steps for newcomers, against the database. The rules are in
 * lib/next-steps.ts. The app ticks steps from records it already keeps — a
 * small group's members, the rotas, event sign-ups, the membership roll —
 * and never unticks one: see the note there.
 */

const stepSelect = {
  id: true,
  position: true,
  title: true,
  detail: true,
  check: true,
  eventId: true,
  nudgeAfterDays: true,
  event: { select: { title: true } },
} satisfies Prisma.NextStepSelect;

export async function listSteps() {
  const steps = await prisma.nextStep.findMany({ select: stepSelect, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  return steps.map((step) => ({
    id: step.id,
    title: step.title,
    detail: step.detail,
    check: step.check,
    eventId: step.eventId,
    eventTitle: step.event?.title ?? null,
    nudgeAfterDays: step.nudgeAfterDays,
    how: checkLabel(step.check, step.event?.title ?? null),
  }));
}

export type StepInput = {
  id?: string | null;
  title: string;
  detail: string | null;
  check: NextStepCheck;
  eventId: string | null;
  nudgeAfterDays: number | null;
};

/**
 * Save the whole path in its new order. A step that keeps its id keeps
 * everybody's ticks; one left out is deleted, with its ticks.
 */
export async function saveSteps(input: readonly StepInput[]) {
  if (input.length > MAX_STEPS) throw new ApiError(400, "too_many", `Up to ${MAX_STEPS} steps.`);
  const eventIds = [...new Set(input.flatMap((step) => (step.check === "EVENT" && step.eventId ? [step.eventId] : [])))];
  if (eventIds.length > 0) {
    const found = await prisma.event.count({ where: { id: { in: eventIds } } });
    if (found !== eventIds.length) throw new ApiError(400, "bad_event", "One of those events no longer exists.");
  }
  await prisma.$transaction(async (tx) => {
    const existing = await tx.nextStep.findMany({ select: { id: true } });
    const known = new Set(existing.map((step) => step.id));
    const kept = new Set(input.flatMap((step) => (step.id ? [step.id] : [])));
    for (const id of kept) {
      if (!known.has(id)) throw new ApiError(400, "bad_step", "One of those steps isn't on the path any more.");
    }
    await tx.nextStep.deleteMany({ where: { id: { notIn: [...kept] } } });
    for (const [position, step] of input.entries()) {
      const data = {
        position,
        title: step.title,
        detail: step.detail,
        check: step.check,
        eventId: step.check === "EVENT" ? step.eventId : null,
        nudgeAfterDays: step.nudgeAfterDays,
      };
      if (step.id) await tx.nextStep.update({ where: { id: step.id }, data });
      else await tx.nextStep.create({ data });
    }
  });
}

/** What the records say about each of these people, in a handful of queries however many there are. */
async function evidenceFor(people: readonly { personId: string; userId: string | null }[], today: IsoDate) {
  const personIds = people.map((person) => person.personId);
  const userIds = people.flatMap((person) => (person.userId ? [person.userId] : []));
  const [groups, rotas, registrations, events] = await Promise.all([
    prisma.smallGroupMember.findMany({ where: { userId: { in: userIds }, status: "ACTIVE" }, select: { userId: true } }),
    prisma.calendarEventPerson.findMany({
      where: { personId: { in: personIds }, event: { deletedAt: null } },
      select: { personId: true },
      distinct: ["personId"],
    }),
    prisma.eventRegistration.findMany({
      where: { userId: { in: userIds }, status: "GOING" },
      select: { userId: true, eventId: true },
    }),
    allEvents(),
  ]);
  const inGroup = new Set(groups.map((row) => row.userId));
  const serving = new Set(rotas.map((row) => row.personId));
  const onRoll = new Set(rollAt(events, today).map((entry) => entry.personId));
  const signedUp = new Map<string, Set<string>>();
  for (const row of registrations) {
    if (!row.userId) continue;
    const set = signedUp.get(row.userId) ?? new Set<string>();
    set.add(row.eventId);
    signedUp.set(row.userId, set);
  }
  return new Map(
    people.map((person): [string, Evidence] => [
      person.personId,
      {
        hasAccount: person.userId !== null,
        inGroup: person.userId !== null && inGroup.has(person.userId),
        serving: serving.has(person.personId),
        member: onRoll.has(person.personId),
        events: (person.userId && signedUp.get(person.userId)) || new Set(),
      },
    ]),
  );
}

const newcomerSelect = {
  id: true,
  startedOn: true,
  cameBy: true,
  guideId: true,
  finishedOn: true,
  stoppedOn: true,
  stoppedWhy: true,
  person: { select: { id: true, displayName: true, userId: true } },
  guide: { select: { displayName: true, name: true, email: true } },
  done: { select: { stepId: true, doneOn: true, by: true } },
} satisfies Prisma.NewcomerSelect;

type NewcomerRow = Prisma.NewcomerGetPayload<{ select: typeof newcomerSelect }>;

/**
 * Tick whatever the records show for everybody still on the path, and mark
 * those who have now done every step as finished. Safe to run as often as
 * anybody likes: a tick is keyed on (newcomer, step).
 */
export async function refresh(today: IsoDate = todayIso()) {
  const [steps, newcomers] = await Promise.all([
    listSteps(),
    prisma.newcomer.findMany({ where: { stoppedOn: null, finishedOn: null }, select: newcomerSelect }),
  ]);
  if (steps.length === 0 || newcomers.length === 0) return { ticked: 0, finished: 0 };
  const evidence = await evidenceFor(
    newcomers.map((row) => ({ personId: row.person.id, userId: row.person.userId })),
    today,
  );

  let ticked = 0;
  let finished = 0;
  for (const newcomer of newcomers) {
    const done = new Set(newcomer.done.map((row) => row.stepId));
    const adding = autoTicks(steps, evidence.get(newcomer.person.id)!, done);
    if (adding.length > 0) {
      const created = await prisma.nextStepDone.createMany({
        data: adding.map((stepId) => ({ newcomerId: newcomer.id, stepId, doneOn: fromIsoDate(today), by: "auto" })),
        skipDuplicates: true,
      });
      ticked += created.count;
      for (const id of adding) done.add(id);
    }
    if (progressOf(steps, done).finished) {
      const claimed = await prisma.newcomer.updateMany({
        where: { id: newcomer.id, finishedOn: null },
        data: { finishedOn: fromIsoDate(today) },
      });
      finished += claimed.count;
    }
  }
  await settleCards();
  return { ticked, finished };
}

/**
 * Close the stall cards nobody needs any more: the step has been done since,
 * or the newcomer finished, stopped or came off the path. A card saying
 * somebody is stuck at a step they've moved past sends a person to chase a
 * problem that solved itself — and teaches them to stop reading the cards.
 */
export async function settleCards() {
  const open = await prisma.followUp.findMany({
    where: { source: "NEXT_STEP", status: "OPEN" },
    select: { id: true, sourceRef: true },
  });
  if (open.length === 0) return 0;
  const refs = open.map((card) => {
    const [newcomerId, stepId] = (card.sourceRef ?? "").split(":");
    return { id: card.id, newcomerId, stepId };
  });
  const [newcomers, ticks] = await Promise.all([
    prisma.newcomer.findMany({
      where: { id: { in: refs.map((ref) => ref.newcomerId) } },
      select: { id: true, finishedOn: true, stoppedOn: true, stoppedWhy: true },
    }),
    prisma.nextStepDone.findMany({
      where: { newcomerId: { in: refs.map((ref) => ref.newcomerId) } },
      select: { newcomerId: true, stepId: true },
    }),
  ]);
  const byId = new Map(newcomers.map((row) => [row.id, row]));
  const done = new Set(ticks.map((row) => `${row.newcomerId}:${row.stepId}`));
  let closed = 0;
  for (const ref of refs) {
    const newcomer = byId.get(ref.newcomerId);
    const outcome = !newcomer
      ? "Taken off the path."
      : newcomer.stoppedOn
        ? `Stopped${newcomer.stoppedWhy ? `: ${newcomer.stoppedWhy}` : "."}`
        : newcomer.finishedOn
          ? "Finished the path."
          : done.has(`${ref.newcomerId}:${ref.stepId}`)
            ? "They've done this step since."
            : null;
    if (!outcome) continue;
    const result = await prisma.followUp.updateMany({
      where: { id: ref.id, status: "OPEN" },
      data: { status: "DONE", outcome, completedAt: new Date() },
    });
    closed += result.count;
  }
  return closed;
}

/**
 * Raise a follow-up for each newcomer who has sat on a step longer than it
 * allows, given to whoever is walking with them. Needs the follow-ups plugin;
 * without it the stall still shows on the page, it just raises no card.
 */
export async function raiseStalls(today: IsoDate = todayIso(), byEmail = "next-steps") {
  if (!(await isPluginEnabled("follow-ups"))) return { raised: 0 };
  const [steps, newcomers] = await Promise.all([
    listSteps(),
    prisma.newcomer.findMany({ where: { stoppedOn: null, finishedOn: null }, select: newcomerSelect }),
  ]);
  const prompts = newcomers.flatMap((newcomer) => {
    const stall = stallOf({
      steps,
      done: newcomer.done.map((row) => ({ stepId: row.stepId, doneOn: toIsoDate(row.doneOn) })),
      startedOn: toIsoDate(newcomer.startedOn),
      today,
      stopped: false,
    });
    return stall ? [{ newcomer, prompt: stallPrompt(newcomer.id, newcomer.person.displayName, stall) }] : [];
  });
  if (prompts.length === 0) return { raised: 0 };

  const existing = new Set(
    (
      await prisma.followUp.findMany({
        where: { source: "NEXT_STEP", sourceRef: { in: prompts.map((row) => row.prompt.sourceRef) } },
        select: { sourceRef: true },
      })
    ).map((row) => row.sourceRef),
  );
  let raised = 0;
  for (const { newcomer, prompt } of prompts) {
    if (existing.has(prompt.sourceRef)) continue;
    try {
      await createFollowUp({
        title: prompt.title,
        note: prompt.note,
        personId: newcomer.person.id,
        assignedToId: newcomer.guideId,
        source: "NEXT_STEP",
        sourceRef: prompt.sourceRef,
        byEmail,
      });
      raised += 1;
    } catch (error) {
      // Two runs at once: the unique index on (source, sourceRef) decides.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  return { raised };
}

function guideName(guide: NewcomerRow["guide"]): string | null {
  return guide ? (guide.displayName ?? guide.name ?? guide.email) : null;
}

/**
 * Everything the office's page needs: the path, everybody on it with where
 * they are, and the funnel for people who started since `since` (all of
 * them when null).
 */
export async function nextStepsForAdmin(since: IsoDate | null, today: IsoDate = todayIso()) {
  const [steps, newcomers, guides, events] = await Promise.all([
    listSteps(),
    prisma.newcomer.findMany({ select: newcomerSelect, orderBy: { startedOn: "desc" } }),
    prisma.user.findMany({
      // Whoever might walk with a newcomer: the staff — admins and anybody in
      // a permission group — and anybody already doing it.
      where: { OR: [{ role: "ADMIN" }, { groupAssignments: { some: {} } }, { newcomersGuided: { some: {} } }] },
      select: { id: true, displayName: true, name: true, email: true },
      orderBy: { email: "asc" },
    }),
    prisma.event.findMany({
      where: { startsAt: { gte: new Date(Date.now() - 365 * 86_400_000) } },
      select: { id: true, title: true, startsAt: true },
      orderBy: { startsAt: "desc" },
      take: 200,
    }),
  ]);

  const rows = newcomers.map((newcomer) => {
    const done = new Set(newcomer.done.map((row) => row.stepId));
    const progress = progressOf(steps, done);
    const stopped = newcomer.stoppedOn !== null;
    const stall = stallOf({
      steps,
      done: newcomer.done.map((row) => ({ stepId: row.stepId, doneOn: toIsoDate(row.doneOn) })),
      startedOn: toIsoDate(newcomer.startedOn),
      today,
      stopped: stopped || newcomer.finishedOn !== null,
    });
    return {
      id: newcomer.id,
      personId: newcomer.person.id,
      name: newcomer.person.displayName,
      hasAccount: newcomer.person.userId !== null,
      startedOn: toIsoDate(newcomer.startedOn),
      cameBy: newcomer.cameBy,
      guideId: newcomer.guideId,
      guide: guideName(newcomer.guide),
      finishedOn: newcomer.finishedOn ? toIsoDate(newcomer.finishedOn) : null,
      stoppedOn: newcomer.stoppedOn ? toIsoDate(newcomer.stoppedOn) : null,
      stoppedWhy: newcomer.stoppedWhy,
      current: progress.current?.title ?? null,
      doneCount: progress.doneCount,
      ticks: Object.fromEntries(
        newcomer.done.map((row) => [row.stepId, { doneOn: toIsoDate(row.doneOn), auto: row.by === "auto" }]),
      ),
      stall: stall ? { step: stall.step.title, days: stall.days } : null,
    };
  });

  const cohort = newcomers.filter((newcomer) => since === null || toIsoDate(newcomer.startedOn) >= since);
  return {
    steps,
    newcomers: rows,
    funnel: funnel(
      steps,
      cohort.map((newcomer) => ({
        done: new Set(newcomer.done.map((row) => row.stepId)),
        stopped: newcomer.stoppedOn !== null,
        finished: newcomer.finishedOn !== null,
      })),
    ),
    guides: guides.map((guide) => ({ id: guide.id, name: guide.displayName ?? guide.name ?? guide.email })),
    events: events.map((event) => ({ id: event.id, title: event.title, on: toIsoDate(event.startsAt) })),
    people: await prisma.person.findMany({
      where: { deletedAt: null, newcomer: null },
      select: { id: true, displayName: true },
      orderBy: { displayName: "asc" },
      take: 2000,
    }),
  };
}

/**
 * Put somebody on the path: somebody already on the people list, or a new
 * name — which, if it matches somebody already there, is them.
 */
export async function addNewcomer(input: {
  personId?: string | null;
  name?: string | null;
  startedOn: IsoDate;
  cameBy: string | null;
  guideId: string | null;
  byEmail: string;
}) {
  let personId = input.personId ?? null;
  if (!personId) {
    const raw = input.name?.trim() ?? "";
    if (!isPlausibleName(raw)) throw new ApiError(400, "bad_name", "Give their name.");
    const displayName = toDisplayName(raw);
    const person = await prisma.person.upsert({
      where: { normalizedName: normalizeName(displayName) },
      update: { deletedAt: null },
      create: { normalizedName: normalizeName(displayName), displayName },
      select: { id: true },
    });
    personId = person.id;
  } else if (!(await prisma.person.findFirst({ where: { id: personId, deletedAt: null }, select: { id: true } }))) {
    throw new ApiError(404, "not_found", "They're not on the people list any more.");
  }
  try {
    const newcomer = await prisma.newcomer.create({
      data: {
        personId,
        startedOn: fromIsoDate(input.startedOn),
        cameBy: input.cameBy,
        guideId: input.guideId,
        createdByEmail: input.byEmail,
      },
      select: { id: true, person: { select: { displayName: true } } },
    });
    // Whatever they've already done counts from the start.
    await refresh();
    return newcomer;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ApiError(409, "already_on_path", "They're already on the path.");
    }
    throw error;
  }
}

export async function updateNewcomer(
  id: string,
  update: { guideId?: string | null; cameBy?: string | null; startedOn?: IsoDate; stop?: { why: string | null } | null },
) {
  const newcomer = await prisma.newcomer.findUnique({ where: { id }, select: { id: true } });
  if (!newcomer) throw new ApiError(404, "not_found", "They're not on the path.");
  await prisma.newcomer.update({
    where: { id },
    data: {
      guideId: update.guideId,
      cameBy: update.cameBy,
      startedOn: update.startedOn ? fromIsoDate(update.startedOn) : undefined,
      ...(update.stop === undefined
        ? {}
        : update.stop === null
          ? { stoppedOn: null, stoppedWhy: null }
          : { stoppedOn: fromIsoDate(todayIso()), stoppedWhy: update.stop.why }),
    },
  });
  if (update.stop) await settleCards();
}

/** Tick a step by hand, or take a tick away. Unticking un-finishes. */
export async function setTick(id: string, stepId: string, ticked: boolean, byEmail: string) {
  const [newcomer, step] = await Promise.all([
    prisma.newcomer.findUnique({ where: { id }, select: { id: true } }),
    prisma.nextStep.findUnique({ where: { id: stepId }, select: { id: true } }),
  ]);
  if (!newcomer || !step) throw new ApiError(404, "not_found", "That isn't on the path.");
  if (ticked) {
    await prisma.nextStepDone.upsert({
      where: { newcomerId_stepId: { newcomerId: id, stepId } },
      create: { newcomerId: id, stepId, doneOn: fromIsoDate(todayIso()), by: byEmail },
      update: {},
    });
    await refresh();
  } else {
    await prisma.$transaction([
      prisma.nextStepDone.deleteMany({ where: { newcomerId: id, stepId } }),
      prisma.newcomer.update({ where: { id }, data: { finishedOn: null } }),
    ]);
  }
}

export async function removeNewcomer(id: string) {
  const newcomer = await prisma.newcomer.findUnique({ where: { id }, select: { id: true, person: { select: { displayName: true } } } });
  if (!newcomer) throw new ApiError(404, "not_found", "They're not on the path.");
  await prisma.newcomer.delete({ where: { id } });
  await settleCards();
  return newcomer;
}

/** A newcomer's own view of the path, or null when they aren't on it. */
export async function myNextSteps(user: User) {
  const newcomer = await prisma.newcomer.findFirst({
    where: { person: { userId: user.id }, stoppedOn: null },
    select: { id: true, finishedOn: true, done: { select: { stepId: true } } },
  });
  if (!newcomer) return null;
  const steps = await listSteps();
  const done = new Set(newcomer.done.map((row) => row.stepId));
  const progress = progressOf(steps, done);
  return {
    finished: newcomer.finishedOn !== null || progress.finished,
    currentId: progress.current?.id ?? null,
    steps: steps.map((step) => ({ id: step.id, title: step.title, detail: step.detail, done: done.has(step.id) })),
  };
}

/** For a member's data download: their place on the path, if they have one. */
export async function nextStepsExport(userId: string) {
  const newcomer = await prisma.newcomer.findFirst({
    where: { person: { userId } },
    select: {
      startedOn: true,
      cameBy: true,
      finishedOn: true,
      stoppedOn: true,
      done: { select: { doneOn: true, step: { select: { title: true } } }, orderBy: { doneOn: "asc" } },
    },
  });
  if (!newcomer) return null;
  return {
    startedOn: toIsoDate(newcomer.startedOn),
    cameBy: newcomer.cameBy,
    finishedOn: newcomer.finishedOn ? toIsoDate(newcomer.finishedOn) : null,
    stoppedOn: newcomer.stoppedOn ? toIsoDate(newcomer.stoppedOn) : null,
    done: newcomer.done.map((row) => ({ step: row.step.title, on: toIsoDate(row.doneOn) })),
  };
}

