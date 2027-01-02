import type { CareSituation, User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { addIsoDays, compareIsoDates, fromIsoDate, toIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { isPlausibleName, normalizeName, toDisplayName } from "@/lib/names";
import {
  caseProblem,
  communionDue,
  dueMilestones,
  milestoneNotice,
  milestones,
  nextVisitDue,
  SITUATION_LABELS,
  visitNotice,
  visitState,
  whoseTurn,
} from "@/lib/pastoral";
import { hasCapability } from "@/lib/permissions";
import { notifySubscribers } from "@/lib/push";

/**
 * The database side of pastoral care. The rules are in lib/pastoral.ts.
 *
 * Two roles. The care team — anybody with `pastoral_visiting`, and admins —
 * sees the list and records visits. Pastoral leads put people on the list,
 * set the rota and read the notes, and being a lead takes the
 * `lead_pastoral_care` grant itself: an admin doesn't read the notes by being
 * an admin. Nothing the audit log records names the person cared for.
 */

export type CareRole = "lead" | "team";

const nameOf = (user: { displayName: string | null; name: string | null; email: string }) =>
  user.displayName?.trim() || user.name?.trim() || user.email;

const userSelect = { id: true, displayName: true, name: true, email: true } as const;

const urlFor = (id: string) => `/care/${id}`;

// --------------------------------------------------------------- access --

/** Everybody granted a capability site-wide, by a group — never by role. */
async function grantedIds(capability: "lead_pastoral_care" | "pastoral_visiting"): Promise<Set<string>> {
  const rows = await prisma.groupAssignment.findMany({
    where: { categoryId: null, seriesId: null, group: { capabilities: { has: capability } } },
    select: { userId: true },
  });
  return new Set(rows.map((row) => row.userId));
}

export async function leadIds(): Promise<Set<string>> {
  return grantedIds("lead_pastoral_care");
}

/** Who can see the list: leads, visitors, and admins. The rota is chosen from these. */
export async function careTeamIds(): Promise<Set<string>> {
  const [leads, visitors, admins] = await Promise.all([
    leadIds(),
    grantedIds("pastoral_visiting"),
    prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } }),
  ]);
  return new Set([...leads, ...visitors, ...admins.map((row) => row.id)]);
}

/** Lead, care team, or neither (null). */
export async function careRole(user: User): Promise<CareRole | null> {
  if ((await leadIds()).has(user.id)) return "lead";
  if (await hasCapability(user, "pastoral_visiting")) return "team";
  return null;
}

function requireLead(role: CareRole) {
  if (role !== "lead") throw new ApiError(403, "not_lead", "Only a pastoral lead can do that.");
}

// ------------------------------------------------------------- summaries --

const caseInclude = {
  person: { select: { id: true, displayName: true, household: { select: { name: true, address: true } } } },
  visitors: { include: { user: { select: userSelect } }, orderBy: { position: "asc" as const } },
  visits: { orderBy: [{ visitedOn: "desc" as const }, { createdAt: "desc" as const }], take: 1 },
};

type CaseRow = NonNullable<Awaited<ReturnType<typeof findCase>>>;

function findCase(id: string) {
  return prisma.careCase.findUnique({ where: { id }, include: caseInclude });
}

async function lastCommunions(caseIds: string[]): Promise<Map<string, IsoDate>> {
  if (caseIds.length === 0) return new Map();
  const rows = await prisma.careVisit.groupBy({
    by: ["caseId"],
    where: { caseId: { in: caseIds }, communion: true },
    _max: { visitedOn: true },
  });
  return new Map(rows.flatMap((row) => (row._max.visitedOn ? [[row.caseId, toIsoDate(row._max.visitedOn)] as const] : [])));
}

function summarise(row: CaseRow, lastCommunionOn: IsoDate | null, team: Set<string>, today: IsoDate) {
  // Somebody who has lost the grant stays on the rota in the database, but
  // isn't anybody's turn, and isn't told.
  const rota = row.visitors.filter((visitor) => team.has(visitor.userId)).map((visitor) => ({ id: visitor.userId, name: nameOf(visitor.user) }));
  const last = row.visits[0] ?? null;
  const startedOn = toIsoDate(row.startedOn);
  const due = nextVisitDue({ startedOn, lastVisitOn: last ? toIsoDate(last.visitedOn) : null, everyDays: row.visitEveryDays });
  const turnId = whoseTurn(
    rota.map((visitor) => visitor.id),
    last?.visitorId ?? null,
  );
  const communion = communionDue({ everyDays: row.communionEveryDays, lastCommunionOn, startedOn });
  const bereavementOn = row.bereavementOn ? toIsoDate(row.bereavementOn) : null;
  return {
    id: row.id,
    personId: row.person.id,
    name: row.person.displayName,
    situation: row.situation,
    situationLabel: SITUATION_LABELS[row.situation],
    startedOn,
    whereToVisit: row.whereToVisit,
    address: row.person.household?.address ?? null,
    forVisitors: row.forVisitors,
    visitEveryDays: row.visitEveryDays,
    communionEveryDays: row.communionEveryDays,
    bereavementOn,
    milestones: bereavementOn ? milestones(bereavementOn) : [],
    closedAt: row.closedAt?.toISOString() ?? null,
    lastVisit: last ? { on: toIsoDate(last.visitedOn), by: last.visitorName } : null,
    due,
    state: visitState(due, today),
    turn: rota.find((visitor) => visitor.id === turnId) ?? null,
    rota,
    lastCommunionOn,
    communionDue: communion,
    communionState: communion ? visitState(communion, today) : null,
  };
}

// ------------------------------------------------------------------ list --

export async function careList(user: User, role: CareRole) {
  const today = todayIso();
  const [team, rows] = await Promise.all([
    careTeamIds(),
    prisma.careCase.findMany({ where: role === "lead" ? {} : { closedAt: null }, include: caseInclude }),
  ]);
  const communions = await lastCommunions(rows.map((row) => row.id));
  const all = rows.map((row) => summarise(row, communions.get(row.id) ?? null, team, today));
  const open = all.filter((entry) => !entry.closedAt).sort((a, b) => compareIsoDates(a.due, b.due) || a.name.localeCompare(b.name));
  const closed = all
    .filter((entry) => entry.closedAt)
    .sort((a, b) => (b.closedAt ?? "").localeCompare(a.closedAt ?? ""))
    .map(({ id, name, situationLabel, closedAt }) => ({ id, name, situationLabel, closedAt }));
  return { role, me: user.id, open, closed, team: role === "lead" ? await teamMembers(team) : [] };
}

async function teamMembers(team: Set<string>) {
  const people = await prisma.user.findMany({ where: { id: { in: [...team] } }, select: userSelect });
  return people.map((person) => ({ id: person.id, name: nameOf(person) })).sort((a, b) => a.name.localeCompare(b.name));
}

// ------------------------------------------------------------------ case --

/** One case. A closed one is for leads only; the notes always are. */
export async function careCase(id: string, role: CareRole) {
  const row = await findCase(id);
  if (!row || (row.closedAt && role !== "lead")) throw new ApiError(404, "not_found", "Not found");
  const [team, communions, visits, notes] = await Promise.all([
    careTeamIds(),
    lastCommunions([id]),
    prisma.careVisit.findMany({ where: { caseId: id }, orderBy: [{ visitedOn: "desc" }, { createdAt: "desc" }] }),
    role === "lead" ? prisma.careNote.findMany({ where: { caseId: id }, orderBy: { createdAt: "asc" } }) : Promise.resolve(null),
  ]);
  return {
    ...summarise(row, communions.get(id) ?? null, team, todayIso()),
    role,
    visits: visits.map((visit) => ({
      id: visit.id,
      on: toIsoDate(visit.visitedOn),
      by: visit.visitorName,
      communion: visit.communion,
      note: visit.note,
    })),
    notes:
      notes?.map((note) => ({ id: note.id, body: note.body, by: note.authorName, at: note.createdAt.toISOString(), fromVisit: note.fromVisit })) ?? null,
    team: role === "lead" ? await teamMembers(team) : [],
  };
}

// ---------------------------------------------------------------- writes --

export type CaseFields = {
  situation: CareSituation;
  startedOn: IsoDate;
  whereToVisit: string | null;
  forVisitors: string | null;
  visitEveryDays: number;
  communionEveryDays: number | null;
  bereavementOn: IsoDate | null;
  rota: string[];
};

async function checkFields(fields: CaseFields) {
  const problem = caseProblem({ ...fields, today: todayIso() });
  if (problem) throw new ApiError(400, "bad_case", problem);
  if (new Set(fields.rota).size !== fields.rota.length) throw new ApiError(400, "bad_rota", "Somebody is on the rota twice.");
  const team = await careTeamIds();
  if (fields.rota.some((id) => !team.has(id))) throw new ApiError(400, "bad_rota", "Everybody on the rota has to be on the care team.");
}

const caseData = (fields: CaseFields) => ({
  situation: fields.situation,
  startedOn: fromIsoDate(fields.startedOn),
  whereToVisit: fields.whereToVisit,
  forVisitors: fields.forVisitors,
  visitEveryDays: fields.visitEveryDays,
  communionEveryDays: fields.communionEveryDays,
  bereavementOn: fields.bereavementOn ? fromIsoDate(fields.bereavementOn) : null,
});

async function tellNewVisitors(caseId: string, name: string, userIds: string[]) {
  await notifySubscribers({ title: "Pastoral care", body: `You're on the rota to visit ${name}.`, url: urlFor(caseId) }, userIds);
}

/** Puts somebody on the list: somebody already on the people list, or a new name. */
export async function openCase(input: CaseFields & { personId: string | null; name: string | null; note: string | null }, user: User, role: CareRole) {
  requireLead(role);
  await checkFields(input);

  let personId = input.personId;
  if (!personId) {
    const raw = input.name?.trim() ?? "";
    if (!isPlausibleName(raw)) throw new ApiError(400, "bad_name", "Give their name.");
    const displayName = toDisplayName(raw);
    personId = (
      await prisma.person.upsert({
        where: { normalizedName: normalizeName(displayName) },
        update: { deletedAt: null },
        create: { normalizedName: normalizeName(displayName), displayName },
        select: { id: true },
      })
    ).id;
  } else if (!(await prisma.person.findFirst({ where: { id: personId, deletedAt: null }, select: { id: true } }))) {
    throw new ApiError(404, "not_found", "They're not on the people list any more.");
  }

  const created = await prisma.$transaction(async (tx) => {
    // One open case per person, checked under a lock on the person so two
    // leads adding the same name at once can't both succeed.
    await tx.$queryRaw`SELECT id FROM "Person" WHERE id = ${personId} FOR UPDATE`;
    const existing = await tx.careCase.findFirst({ where: { personId, closedAt: null }, include: { person: { select: { displayName: true } } } });
    if (existing) throw new ApiError(409, "already_open", `${existing.person.displayName} is already on the care list.`);
    return tx.careCase.create({
      data: {
        ...caseData(input),
        personId: personId!,
        openedByEmail: user.email,
        visitors: { create: input.rota.map((userId, position) => ({ userId, position })) },
        notes: input.note ? { create: { body: input.note, authorEmail: user.email, authorName: nameOf(user) } } : undefined,
      },
      include: { person: { select: { displayName: true } } },
    });
  });
  await logAudit(user.email, "open", "care-case", created.id, null);
  await tellNewVisitors(created.id, created.person.displayName, input.rota.filter((id) => id !== user.id));
  return careCase(created.id, role);
}

export async function updateCase(id: string, fields: CaseFields, user: User, role: CareRole) {
  requireLead(role);
  await checkFields(fields);
  const before = await prisma.careCase.findUnique({ where: { id }, include: { visitors: true, person: { select: { displayName: true } } } });
  if (!before) throw new ApiError(404, "not_found", "Not found");
  const dateChanged = (before.bereavementOn ? toIsoDate(before.bereavementOn) : null) !== fields.bereavementOn;
  await prisma.$transaction([
    prisma.careVisitor.deleteMany({ where: { caseId: id } }),
    prisma.careCase.update({
      where: { id },
      data: {
        ...caseData(fields),
        // A corrected date of death starts its reminders again.
        ...(dateChanged ? { milestonesSent: [] } : {}),
        visitors: { create: fields.rota.map((userId, position) => ({ userId, position })) },
      },
    }),
  ]);
  await logAudit(user.email, "update", "care-case", id, null);
  const had = new Set(before.visitors.map((visitor) => visitor.userId));
  await tellNewVisitors(
    id,
    before.person.displayName,
    fields.rota.filter((userId) => !had.has(userId) && userId !== user.id),
  );
  return careCase(id, role);
}

/** Takes somebody off the list, or puts them back. A note, if given, goes in the leads' notes. */
export async function setClosed(id: string, closed: boolean, note: string | null, user: User, role: CareRole) {
  requireLead(role);
  const row = await prisma.careCase.findUnique({ where: { id }, select: { personId: true, closedAt: true } });
  if (!row) throw new ApiError(404, "not_found", "Not found");
  if (!closed && row.closedAt) {
    const other = await prisma.careCase.findFirst({ where: { personId: row.personId, closedAt: null, NOT: { id } }, select: { id: true } });
    if (other) throw new ApiError(409, "already_open", "They're already back on the list.");
  }
  await prisma.careCase.update({
    where: { id },
    data: {
      closedAt: closed ? (row.closedAt ?? new Date()) : null,
      notes: note ? { create: { body: note, authorEmail: user.email, authorName: nameOf(user) } } : undefined,
    },
  });
  await logAudit(user.email, closed ? "close" : "reopen", "care-case", id, null);
  return careCase(id, role);
}

export async function addNote(id: string, body: string, user: User, role: CareRole) {
  requireLead(role);
  if (!(await prisma.careCase.findUnique({ where: { id }, select: { id: true } }))) throw new ApiError(404, "not_found", "Not found");
  await prisma.careNote.create({ data: { caseId: id, body, authorEmail: user.email, authorName: nameOf(user) } });
  return careCase(id, role);
}

/**
 * Records a visit. Anybody on the care team can, on the rota or not — the
 * minister calling in counts. A note for the leads goes in their notes, which
 * the visitor then can't read.
 */
export async function logVisit(
  id: string,
  input: { visitedOn: IsoDate; communion: boolean; note: string | null; forLeads: string | null },
  user: User,
  role: CareRole,
) {
  const row = await prisma.careCase.findUnique({ where: { id }, include: { person: { select: { displayName: true } } } });
  if (!row) throw new ApiError(404, "not_found", "Not found");
  if (row.closedAt) throw new ApiError(409, "closed", "They're not on the care list any more.");
  const today = todayIso();
  if (compareIsoDates(input.visitedOn, today) > 0) throw new ApiError(400, "future", "A visit can't be recorded before it happens.");
  if (compareIsoDates(input.visitedOn, addIsoDays(today, -366)) < 0) throw new ApiError(400, "too_old", "That's more than a year ago.");

  await prisma.$transaction([
    prisma.careVisit.create({
      data: {
        caseId: id,
        visitorId: user.id,
        visitorName: nameOf(user),
        visitedOn: fromIsoDate(input.visitedOn),
        communion: input.communion,
        note: input.note,
      },
    }),
    ...(input.forLeads
      ? [prisma.careNote.create({ data: { caseId: id, body: input.forLeads, authorEmail: user.email, authorName: nameOf(user), fromVisit: true } })]
      : []),
  ]);
  if (input.forLeads) {
    const leads = [...(await leadIds())].filter((leadId) => leadId !== user.id);
    await notifySubscribers({ title: "Pastoral care", body: `A visitor left a note about ${row.person.displayName}.`, url: urlFor(id) }, leads);
  }
  return careCase(id, role);
}

/** People to choose from when putting somebody on the list. */
export async function searchPeople(query: string) {
  const q = query.trim();
  if (q.length < 2) return [];
  const rows = await prisma.person.findMany({
    where: { deletedAt: null, displayName: { contains: q, mode: "insensitive" } },
    select: {
      id: true,
      displayName: true,
      household: { select: { name: true } },
      careCases: { where: { closedAt: null }, select: { id: true } },
    },
    orderBy: { displayName: "asc" },
    take: 10,
  });
  return rows.map((row) => ({ id: row.id, name: row.displayName, household: row.household?.name ?? null, onList: row.careCases.length > 0 }));
}

// ------------------------------------------------------------- reminders --

/**
 * The daily reminders. A visit that has come due tells whoever's turn it is
 * (or the leads, with nobody on the rota), once per due date. After a death,
 * a month, six months and a year on, the leads and the rota are told — the
 * last of those usually long after anybody is visiting, so a closed case
 * still gets it. Each is claimed before it's sent.
 */
export async function sendCareReminders() {
  const today = todayIso();
  const [team, leads, open, bereaved] = await Promise.all([
    careTeamIds(),
    leadIds(),
    prisma.careCase.findMany({ where: { closedAt: null }, include: caseInclude }),
    prisma.careCase.findMany({
      where: { bereavementOn: { not: null, gte: fromIsoDate(addIsoDays(today, -400)) } },
      include: caseInclude,
    }),
  ]);
  const communions = await lastCommunions(open.map((row) => row.id));
  let visits = 0;
  let sent = 0;

  for (const row of open) {
    const entry = summarise(row, communions.get(row.id) ?? null, team, today);
    if (compareIsoDates(entry.due, today) > 0) continue;
    const claimed = await prisma.careCase.updateMany({
      where: { id: row.id, closedAt: null, OR: [{ remindedForDue: null }, { remindedForDue: { not: fromIsoDate(entry.due) } }] },
      data: { remindedForDue: fromIsoDate(entry.due) },
    });
    if (claimed.count === 0) continue;
    const communion = entry.communionDue !== null && compareIsoDates(entry.communionDue, today) <= 0;
    const notice = visitNotice({ name: entry.name, turn: entry.turn ? "yours" : "nobody", communion });
    await notifySubscribers({ ...notice, url: urlFor(row.id) }, entry.turn ? [entry.turn.id] : [...leads]);
    visits += 1;
  }

  for (const row of bereaved) {
    const keys = dueMilestones({ bereavementOn: toIsoDate(row.bereavementOn!), sent: row.milestonesSent, today });
    for (const key of keys) {
      const claimed = await prisma.careCase.updateMany({
        where: { id: row.id, NOT: { milestonesSent: { has: key } } },
        data: { milestonesSent: { push: key } },
      });
      if (claimed.count === 0) continue;
      const rota = row.closedAt ? [] : row.visitors.filter((visitor) => team.has(visitor.userId)).map((visitor) => visitor.userId);
      await notifySubscribers({ ...milestoneNotice(key, row.person.displayName), url: urlFor(row.id) }, [...new Set([...leads, ...rota])]);
      sent += 1;
    }
  }
  return { visits, milestones: sent };
}

// ---------------------------------------------------------- their data --

/**
 * For a member's own download: that they were cared for, and when, and the
 * visits they made — not what anybody wrote, which is about other people as
 * much as them. A copy of that is asked for from the minister.
 */
export async function pastoralExport(userId: string) {
  const person = await prisma.person.findUnique({ where: { userId }, select: { id: true } });
  const [cared, visits] = await Promise.all([
    person
      ? prisma.careCase.findMany({ where: { personId: person.id }, select: { situation: true, startedOn: true, closedAt: true }, orderBy: { startedOn: "asc" } })
      : Promise.resolve([]),
    prisma.careVisit.findMany({ where: { visitorId: userId }, select: { visitedOn: true, communion: true }, orderBy: { visitedOn: "asc" } }),
  ]);
  return {
    caredFor: cared.map((row) => ({
      situation: SITUATION_LABELS[row.situation],
      from: toIsoDate(row.startedOn),
      until: row.closedAt ? toIsoDate(row.closedAt) : null,
      notes: "Ask the minister",
    })),
    visitsMade: visits.map((visit) => ({ on: toIsoDate(visit.visitedOn), communion: visit.communion })),
  };
}
