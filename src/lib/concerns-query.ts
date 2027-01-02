import type { ConcernAbout, ConcernEntryKind, ConcernStatus, User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import {
  chaseDue,
  keepUntilProblem,
  leadChangeLine,
  leadNotice,
  mayRead,
  nextReference,
  raiseProblem,
  reporterLine,
  reviewDue,
  STATUS_LABELS,
  suggestedKeepUntil,
} from "@/lib/concerns";
import { formatIsoDate, fromIsoDate, toIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { notifySubscribers, notifyUrgently } from "@/lib/push";

/**
 * The database side of safeguarding concerns. See lib/concerns.ts for the
 * rules. Two habits throughout: every read of a concern goes through
 * `readable`, and nothing about a concern is written to the audit log except
 * a deletion after review.
 */

const nameOf = (user: { displayName: string | null; name: string | null; email: string }) =>
  user.displayName?.trim() || user.name?.trim() || user.email;

const userSelect = { id: true, displayName: true, name: true, email: true } as const;

/** A notice that leaks nothing if somebody else sees the lock screen. */
const urlFor = (id: string) => `/safeguarding/${id}`;

// ---------------------------------------------------------------- leads --

export async function currentLeadIds(): Promise<Set<string>> {
  const rows = await prisma.safeguardingLead.findMany({ select: { userId: true } });
  return new Set(rows.map((row) => row.userId));
}

export async function isLead(userId: string): Promise<boolean> {
  return (await prisma.safeguardingLead.count({ where: { userId } })) > 0;
}

async function outsideContact(): Promise<string | null> {
  const settings = await prisma.safeguardingSettings.findUnique({ where: { id: "singleton" }, select: { concernsOutsideContact: true } });
  return settings?.concernsOutsideContact ?? null;
}

/** Who a concern can go to, for the form. */
export async function raisePage() {
  const [leads, contact] = await Promise.all([
    prisma.safeguardingLead.findMany({ include: { user: { select: userSelect } }, orderBy: [{ deputy: "asc" }, { createdAt: "asc" }] }),
    outsideContact(),
  ]);
  return {
    leads: leads.map((lead) => ({ id: lead.userId, name: nameOf(lead.user), deputy: lead.deputy })),
    outsideContact: contact,
  };
}

// -------------------------------------------------------------- raising --

export type RaiseInput = {
  about: ConcernAbout;
  subjectName: string | null;
  aboutWorker: boolean;
  immediateDanger: boolean;
  happenedOn: IsoDate | null;
  place: string | null;
  account: string;
  othersAware: string | null;
  reporterContact: string | null;
  recipients: string[];
};

/**
 * Raises a concern. The leads not chosen are recorded as left off, so the
 * concern can never be passed to them. References are numbered under an
 * advisory lock so two raised at once don't share one.
 */
export async function raise(input: RaiseInput, user: User) {
  const leads = [...(await currentLeadIds())];
  const problem = raiseProblem({ account: input.account, recipients: input.recipients, leads });
  if (problem) throw new ApiError(400, "refused", problem);
  const recipients = [...new Set(input.recipients)];

  const concern = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(720211)`;
    const year = new Date().getFullYear();
    const taken = await tx.safeguardingConcern.findMany({ where: { reference: { startsWith: `SC-${year}-` } }, select: { reference: true } });
    return tx.safeguardingConcern.create({
      data: {
        reference: nextReference(year, taken.map((row) => row.reference)),
        reporterId: user.id,
        reporterName: nameOf(user),
        reporterContact: input.reporterContact,
        about: input.about,
        subjectName: input.subjectName,
        aboutWorker: input.aboutWorker,
        immediateDanger: input.immediateDanger,
        happenedOn: input.happenedOn ? fromIsoDate(input.happenedOn) : null,
        place: input.place,
        account: input.account.trim(),
        othersAware: input.othersAware,
        access: {
          create: leads.map((userId) => ({ userId, excluded: !recipients.includes(userId) })),
        },
      },
      select: { id: true, reference: true, immediateDanger: true },
    });
  });
  await notifyUrgently({ ...leadNotice({ immediateDanger: concern.immediateDanger }), url: urlFor(concern.id) }, recipients);
  return { id: concern.id, reference: concern.reference };
}

/** What somebody has raised: their own words, and whether a lead has read it. Never the lead's record. */
export async function myConcerns(userId: string) {
  const rows = await prisma.safeguardingConcern.findMany({
    where: { reporterId: userId },
    include: { entries: { where: { kind: "REPORTER" }, orderBy: { createdAt: "asc" }, select: { id: true, body: true, createdAt: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => ({
    id: row.id,
    reference: row.reference,
    raisedAt: row.createdAt.toISOString(),
    line: reporterLine(row.acknowledgedAt),
    account: row.account,
    more: row.entries.map((entry) => ({ id: entry.id, body: entry.body, at: entry.createdAt.toISOString() })),
  }));
}

/** The reporter adds to what they wrote. */
export async function addMore(concernId: string, user: User, body: string) {
  const concern = await prisma.safeguardingConcern.findUnique({ where: { id: concernId }, include: { access: true } });
  if (!concern || concern.reporterId !== user.id) throw new ApiError(404, "not_found", "Not found");
  await prisma.concernEntry.create({
    data: { concernId, kind: "REPORTER", body: body.trim(), authorEmail: user.email, authorName: nameOf(user) },
  });
  const readers = readersOf(concern.access, await currentLeadIds());
  await notifyUrgently({ title: "More has been added to a safeguarding concern", body: "Open it in the app.", url: urlFor(concernId) }, readers);
}

// ---------------------------------------------------------------- reads --

function readersOf(access: { userId: string; excluded: boolean }[], leads: Set<string>): string[] {
  const anyRecipientStillLead = access.some((row) => !row.excluded && leads.has(row.userId));
  return [...leads].filter((userId) =>
    mayRead({ isLead: true, access: access.find((row) => row.userId === userId) ?? null, anyRecipientStillLead }),
  );
}

async function readable(concernId: string, user: User) {
  const [concern, leads] = await Promise.all([
    prisma.safeguardingConcern.findUnique({ where: { id: concernId }, include: { access: true } }),
    currentLeadIds(),
  ]);
  // The same answer for "no such concern" and "not yours": a 404 says nothing about whether one exists.
  if (!concern || !readersOf(concern.access, leads).includes(user.id)) throw new ApiError(404, "not_found", "Not found");
  return { concern, leads };
}

/** The concerns a lead can read, newest first, unread at the top. */
export async function listForLead(user: User) {
  const leads = await currentLeadIds();
  if (!leads.has(user.id)) throw new ApiError(404, "not_found", "Not found");
  const today = todayIso();
  const rows = await prisma.safeguardingConcern.findMany({
    include: { access: true, _count: { select: { entries: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows
    .filter((row) => readersOf(row.access, leads).includes(user.id))
    .map((row) => ({
      id: row.id,
      reference: row.reference,
      about: row.about,
      subjectName: row.subjectName,
      aboutWorker: row.aboutWorker,
      immediateDanger: row.immediateDanger,
      status: row.status,
      raisedAt: row.createdAt.toISOString(),
      unread: !row.acknowledgedAt,
      entries: row._count.entries,
      reviewDue: reviewDue({ status: row.status, keepUntil: row.keepUntil ? toIsoDate(row.keepUntil) : null }, today),
    }))
    .sort((a, b) => Number(b.unread) - Number(a.unread) || Number(b.reviewDue) - Number(a.reviewDue));
}

/**
 * One concern, for a lead. Opening it is recorded for the other leads to see,
 * and the first opening is what tells the reporter it has been read.
 */
export async function concernForLead(concernId: string, user: User, options: { opened: boolean } = { opened: true }) {
  const { concern, leads } = await readable(concernId, user);
  const now = new Date();
  // A write returns the concern too; only an actual opening is recorded.
  if (options.opened) await prisma.concernView.create({ data: { concernId, email: user.email, name: nameOf(user) } });
  if (!concern.acknowledgedAt) {
    await prisma.safeguardingConcern.updateMany({ where: { id: concernId, acknowledgedAt: null }, data: { acknowledgedAt: now } });
  }
  const [entries, views, leadRows, reporter] = await Promise.all([
    prisma.concernEntry.findMany({ where: { concernId }, orderBy: { createdAt: "asc" } }),
    prisma.concernView.findMany({ where: { concernId }, orderBy: { at: "desc" }, take: 50 }),
    prisma.safeguardingLead.findMany({ include: { user: { select: userSelect } } }),
    concern.reporterId ? prisma.user.findUnique({ where: { id: concern.reporterId }, select: { email: true } }) : null,
  ]);
  const accessOf = new Map(concern.access.map((row) => [row.userId, row]));
  const readers = new Set(readersOf(concern.access, leads));
  const today = todayIso();
  const keepUntil = concern.keepUntil ? toIsoDate(concern.keepUntil) : null;

  return {
    id: concern.id,
    reference: concern.reference,
    status: concern.status,
    about: concern.about,
    subjectName: concern.subjectName,
    aboutWorker: concern.aboutWorker,
    immediateDanger: concern.immediateDanger,
    happenedOn: concern.happenedOn ? toIsoDate(concern.happenedOn) : null,
    place: concern.place,
    account: concern.account,
    othersAware: concern.othersAware,
    reporterName: concern.reporterName,
    reporterContact: concern.reporterContact,
    reporterEmail: reporter?.email ?? null,
    raisedAt: concern.createdAt.toISOString(),
    keepUntil,
    reviewDue: reviewDue({ status: concern.status, keepUntil }, today),
    suggestedKeepUntil: suggestedKeepUntil({ about: concern.about, aboutWorker: concern.aboutWorker, closedOn: today }),
    entries: entries.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      body: entry.body,
      referredTo: entry.referredTo,
      by: entry.authorName,
      at: entry.createdAt.toISOString(),
    })),
    views: views.map((view) => ({ name: view.name, at: view.at.toISOString() })),
    readers: leadRows.filter((lead) => readers.has(lead.userId)).map((lead) => nameOf(lead.user)),
    leftOff: leadRows.filter((lead) => accessOf.get(lead.userId)?.excluded).map((lead) => nameOf(lead.user)),
    canShareWith: leadRows
      .filter((lead) => !readers.has(lead.userId) && !accessOf.get(lead.userId)?.excluded)
      .map((lead) => ({ id: lead.userId, name: nameOf(lead.user) })),
  };
}

// --------------------------------------------------------------- writes --

async function systemEntry(concernId: string, user: User, body: string) {
  await prisma.concernEntry.create({ data: { concernId, kind: "SYSTEM", body, authorEmail: user.email, authorName: nameOf(user) } });
}

export async function addEntry(
  concernId: string,
  user: User,
  input: { kind: Exclude<ConcernEntryKind, "REPORTER" | "SYSTEM">; body: string; referredTo: string | null },
) {
  await readable(concernId, user);
  if (input.kind === "REFERRAL" && !input.referredTo) throw new ApiError(400, "referred_to", "Say who it was referred to.");
  await prisma.concernEntry.create({
    data: {
      concernId,
      kind: input.kind,
      body: input.body.trim(),
      referredTo: input.kind === "REFERRAL" ? input.referredTo : null,
      authorEmail: user.email,
      authorName: nameOf(user),
    },
  });
}

/** Changes the status. Closing needs a review date; reopening clears it. */
export async function setStatus(concernId: string, user: User, input: { status: ConcernStatus; keepUntil: IsoDate | null }) {
  const { concern } = await readable(concernId, user);
  if (concern.status === input.status) return;
  const today = todayIso();
  if (input.status === "CLOSED") {
    if (!input.keepUntil) throw new ApiError(400, "keep_until", "Choose when it should come up for review.");
    const problem = keepUntilProblem(input.keepUntil, today);
    if (problem) throw new ApiError(400, "keep_until", problem);
  }
  const closing = input.status === "CLOSED";
  await prisma.safeguardingConcern.update({
    where: { id: concernId },
    data: {
      status: input.status,
      closedAt: closing ? new Date() : null,
      keepUntil: closing && input.keepUntil ? fromIsoDate(input.keepUntil) : null,
    },
  });
  await systemEntry(
    concernId,
    user,
    closing && input.keepUntil
      ? `Closed. Comes up for review on ${formatIsoDate(input.keepUntil, { weekday: false, year: true })}.`
      : `${concern.status === "CLOSED" ? "Reopened" : "Status changed"}: ${STATUS_LABELS[input.status]}.`,
  );
}

/** Passes a concern to another lead. Never to one the reporter left off. */
export async function shareWith(concernId: string, user: User, leadUserId: string) {
  const { concern, leads } = await readable(concernId, user);
  const access = concern.access.find((row) => row.userId === leadUserId);
  if (!leads.has(leadUserId)) throw new ApiError(400, "not_lead", "They don't receive concerns.");
  if (access?.excluded) throw new ApiError(409, "left_off", "The person who raised this asked for it not to go to them.");
  if (readersOf(concern.access, leads).includes(leadUserId)) return;
  const lead = await prisma.user.findUniqueOrThrow({ where: { id: leadUserId }, select: userSelect });
  await prisma.concernAccess.upsert({
    where: { concernId_userId: { concernId, userId: leadUserId } },
    create: { concernId, userId: leadUserId },
    update: { excluded: false },
  });
  await systemEntry(concernId, user, `Shared with ${nameOf(lead)}.`);
  await notifyUrgently({ title: "A safeguarding concern has been shared with you", body: "Open it in the app.", url: urlFor(concernId) }, [leadUserId]);
}

/** A closed concern kept longer after review. */
export async function keepLonger(concernId: string, user: User, keepUntil: IsoDate) {
  const { concern } = await readable(concernId, user);
  if (concern.status !== "CLOSED") throw new ApiError(409, "not_closed", "Only a closed concern has a review date.");
  const problem = keepUntilProblem(keepUntil, todayIso());
  if (problem) throw new ApiError(400, "keep_until", problem);
  await prisma.safeguardingConcern.update({ where: { id: concernId }, data: { keepUntil: fromIsoDate(keepUntil) } });
  await systemEntry(concernId, user, `Reviewed and kept. Comes up again on ${formatIsoDate(keepUntil, { weekday: false, year: true })}.`);
}

/**
 * Deletes a closed concern that has reached its review date, with its record.
 * The one thing about a concern that goes in the audit log, as its reference
 * and nothing else: somebody deleting a safeguarding record should be
 * answerable for it.
 */
export async function deleteAfterReview(concernId: string, user: User) {
  const { concern } = await readable(concernId, user);
  if (!reviewDue({ status: concern.status, keepUntil: concern.keepUntil ? toIsoDate(concern.keepUntil) : null }, todayIso())) {
    throw new ApiError(409, "not_due", "It can only be deleted once it is closed and has reached its review date.");
  }
  await prisma.safeguardingConcern.delete({ where: { id: concernId } });
  await logAudit(user.email, "delete", "safeguarding-concern", concernId, `${concern.reference}, after review`);
}

// -------------------------------------------------- naming the leads --

/** The leads, for whoever manages people. Nothing about any concern but how many nobody can read. */
export async function leadsForAdmin() {
  const [leads, contact, concerns] = await Promise.all([
    prisma.safeguardingLead.findMany({ include: { user: { select: userSelect } }, orderBy: { createdAt: "asc" } }),
    outsideContact(),
    prisma.safeguardingConcern.findMany({ where: { status: { not: "CLOSED" } }, select: { access: { select: { userId: true, excluded: true } } } }),
  ]);
  const ids = new Set(leads.map((lead) => lead.userId));
  return {
    leads: leads.map((lead) => ({ userId: lead.userId, name: nameOf(lead.user), email: lead.user.email, deputy: lead.deputy })),
    outsideContact: contact,
    unreadable: concerns.filter((concern) => readersOf(concern.access, ids).length === 0).length,
  };
}

/**
 * Sets who the leads are. Every change is told to everybody who was a lead
 * before or is one after, and written to the audit log, so a lead can't be
 * added quietly — by somebody adding themselves, say.
 */
export async function setLeads(asked: { email: string; deputy: boolean }[], by: User) {
  const before = await prisma.safeguardingLead.findMany({ include: { user: { select: userSelect } } });
  const emails = [...new Set(asked.map((row) => row.email.trim().toLowerCase()))];
  const people = await prisma.user.findMany({ where: { email: { in: emails, mode: "insensitive" } }, select: userSelect });
  const missing = emails.filter((email) => !people.some((person) => person.email.toLowerCase() === email));
  if (missing.length > 0) throw new ApiError(400, "no_user", `Nobody has an account with ${missing.join(", ")}. They need to sign in once first.`);
  const wanted = emails.map((email) => {
    const person = people.find((row) => row.email.toLowerCase() === email)!;
    return { userId: person.id, deputy: asked.find((row) => row.email.trim().toLowerCase() === email)!.deputy };
  });
  const nameById = new Map([...before.map((row) => [row.userId, nameOf(row.user)] as const), ...people.map((p) => [p.id, nameOf(p)] as const)]);
  const changes: { userId: string; change: "added" | "removed" | "deputy" | "lead" }[] = [];
  for (const row of wanted) {
    const was = before.find((lead) => lead.userId === row.userId);
    if (!was) changes.push({ userId: row.userId, change: "added" });
    else if (was.deputy !== row.deputy) changes.push({ userId: row.userId, change: row.deputy ? "deputy" : "lead" });
  }
  for (const was of before) if (!wanted.some((row) => row.userId === was.userId)) changes.push({ userId: was.userId, change: "removed" });
  if (changes.length === 0) return;

  await prisma.$transaction([
    prisma.safeguardingLead.deleteMany({ where: { userId: { notIn: wanted.map((row) => row.userId) } } }),
    ...wanted.map((row) =>
      prisma.safeguardingLead.upsert({
        where: { userId: row.userId },
        create: { userId: row.userId, deputy: row.deputy, addedByEmail: by.email },
        update: { deputy: row.deputy },
      }),
    ),
  ]);
  const byName = nameOf(by);
  const told = [...new Set([...before.map((row) => row.userId), ...wanted.map((row) => row.userId)])];
  for (const change of changes) {
    const line = leadChangeLine({ name: nameById.get(change.userId) ?? "Somebody", change: change.change, by: byName });
    await logAudit(by.email, `safeguarding-lead-${change.change}`, "user", change.userId, line);
    await notifySubscribers({ title: "Safeguarding leads changed", body: line, url: "/safeguarding" }, told);
  }
}

export async function setOutsideContact(text: string | null, by: User) {
  await prisma.safeguardingSettings.upsert({
    where: { id: "singleton" },
    create: { id: "singleton", concernsOutsideContact: text },
    update: { concernsOutsideContact: text },
  });
  await logAudit(by.email, "update", "safeguarding-settings", "singleton", "Who to contact outside the church");
}

// ------------------------------------------------------------ the job --

/**
 * Reminds the leads about concerns nobody has opened. Each is claimed before
 * anything is sent, so running the job twice reminds nobody twice.
 */
export async function chaseUnread(now = new Date()) {
  const [rows, leads] = await Promise.all([
    prisma.safeguardingConcern.findMany({ where: { acknowledgedAt: null, status: { not: "CLOSED" } }, include: { access: true } }),
    currentLeadIds(),
  ]);
  let chased = 0;
  for (const concern of chaseDue(rows, now)) {
    const { count } = await prisma.safeguardingConcern.updateMany({
      where: { id: concern.id, lastChasedAt: concern.lastChasedAt },
      data: { lastChasedAt: now },
    });
    if (count === 0) continue;
    const readers = readersOf(concern.access, leads);
    if (readers.length === 0) continue;
    await notifyUrgently({ ...leadNotice({ immediateDanger: concern.immediateDanger, chase: true }), url: urlFor(concern.id) }, readers);
    chased += 1;
  }
  return { chased };
}

/**
 * For somebody's data download: that they raised a concern, and when. The
 * record itself is asked for from the safeguarding lead, who can weigh what
 * in it belongs to other people.
 */
export async function concernsExport(userId: string) {
  const rows = await prisma.safeguardingConcern.findMany({ where: { reporterId: userId }, select: { reference: true, createdAt: true }, orderBy: { createdAt: "asc" } });
  return rows.map((row) => ({ reference: row.reference, raised: row.createdAt.toISOString(), copy: "Ask a safeguarding lead" }));
}
