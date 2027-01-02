import type { GiftSource, OccasionKind, OccasionStatus, Prisma, User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { fromIsoDate, toIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import { prisma, type PrismaTransaction } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import {
  enquirerLine,
  entryProblem,
  feeProblem,
  feeTotals,
  KIND_NOUNS,
  moveProblem,
  nextRegisterNumber,
  occasionTitle,
  REGISTER_NAMES,
  registerCsv,
  registerNumberProblem,
  whenLine,
  type RegisterDetails,
} from "@/lib/occasions";
import { isPluginEnabled } from "@/lib/plugins";
import { notifySubscribers } from "@/lib/push";
import { book, cancelBooking } from "@/lib/resources-query";

/**
 * The database side of baptisms, weddings and funerals. The rules are in
 * lib/occasions.ts.
 */

const nameOf = (user: { displayName: string | null; name: string | null; email: string }) =>
  user.displayName?.trim() || user.name?.trim() || user.email;

const userSelect = { id: true, displayName: true, name: true, email: true } as const;

const adminUrl = (id: string) => `/admin/occasions/${id}`;

/** Whoever can arrange them: the grant, site-wide, and admins. */
async function arrangerIds(): Promise<string[]> {
  const rows = await prisma.user.findMany({
    where: {
      OR: [
        { role: "ADMIN" },
        { groupAssignments: { some: { categoryId: null, seriesId: null, group: { capabilities: { has: "arrange_occasions" } } } } },
      ],
    },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

// -------------------------------------------------------------- enquiries --

export type EnquiryInput = {
  kind: OccasionKind;
  names: string;
  preferredDates: string | null;
  message: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
};

/** Somebody asks. Signed in or not — most people asking for a wedding or a funeral have no account. */
export async function enquire(input: EnquiryInput, user: User | null) {
  const occasion = await prisma.occasion.create({
    data: { ...input, contactEmail: input.contactEmail.toLowerCase(), enquirerId: user?.id ?? null },
  });
  const noun = KIND_NOUNS[input.kind];
  await notifySubscribers(
    { title: `New enquiry: a ${noun}`, body: `From ${input.contactName}.`, url: adminUrl(occasion.id) },
    await arrangerIds(),
  );
  await sendEmail(
    input.contactEmail,
    `Your enquiry about a ${noun}`,
    `Thank you for getting in touch about a ${noun}. We've got your enquiry, and somebody from the church will be in touch soon.`,
    user ? "/occasions" : undefined,
  );
  return { id: occasion.id };
}

/** What somebody has asked for, by their account or the address they gave. */
export async function myOccasions(user: User) {
  const rows = await prisma.occasion.findMany({
    where: { OR: [{ enquirerId: user.id }, { contactEmail: { equals: user.email, mode: "insensitive" } }] },
    include: {
      minister: { select: userSelect },
      sessions: { orderBy: { startsAt: "asc" } },
      fees: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => {
    const open = row.status !== "DECLINED" && row.status !== "WITHDRAWN";
    return {
      id: row.id,
      kind: row.kind,
      names: row.names,
      status: row.status,
      askedAt: row.createdAt.toISOString(),
      line: enquirerLine({ kind: row.kind, status: row.status, startsAt: row.startsAt, place: row.place, minister: row.minister ? nameOf(row.minister) : null }),
      sessions: open ? row.sessions.map((session) => ({ id: session.id, title: session.title, when: whenLine(session.startsAt), done: session.done })) : [],
      fees: open ? row.fees.map((fee) => ({ id: fee.id, description: fee.description, amount: fee.amount, paid: fee.paidOn !== null })) : [],
    };
  });
}

// ------------------------------------------------------------------ admin --

export async function occasionList() {
  const rows = await prisma.occasion.findMany({
    include: { minister: { select: userSelect }, fees: { select: { amount: true, paidOn: true } }, registerEntry: { select: { number: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    status: row.status,
    names: row.names,
    contactName: row.contactName,
    startsAt: row.startsAt?.toISOString() ?? null,
    minister: row.minister ? nameOf(row.minister) : null,
    askedAt: row.createdAt.toISOString(),
    owed: feeTotals(row.fees).owed,
    entry: row.registerEntry?.number ?? null,
  }));
}

async function findOccasion(id: string) {
  const row = await prisma.occasion.findUnique({
    where: { id },
    include: {
      minister: { select: userSelect },
      booking: { include: { resource: { select: { id: true, name: true } } } },
      sessions: { orderBy: { startsAt: "asc" } },
      fees: { include: { fund: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      registerEntry: { select: { id: true, number: true } },
    },
  });
  if (!row) throw new ApiError(404, "not_found", "Not found");
  return row;
}

export async function occasionDetail(id: string) {
  const row = await findOccasion(id);
  const [ministers, rooms, funds] = await Promise.all([
    prisma.user.findMany({ where: { OR: [{ role: "ADMIN" }, { groupAssignments: { some: {} } }] }, select: userSelect }),
    (await isPluginEnabled("resources"))
      ? prisma.resource.findMany({ where: { active: true, kind: "ROOM" }, select: { id: true, name: true }, orderBy: { position: "asc" } })
      : Promise.resolve([]),
    prisma.givingFund.findMany({ where: { active: true }, select: { id: true, name: true, restricted: true }, orderBy: { position: "asc" } }),
  ]);
  const minister = row.minister ? nameOf(row.minister) : "";
  const [first, second] = row.kind === "WEDDING" ? row.names.split(/\s+(?:and|&)\s+/i) : [];
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    names: row.names,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    hasAccount: row.enquirerId !== null,
    preferredDates: row.preferredDates,
    message: row.message,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    ministerId: row.ministerId,
    minister: minister || null,
    place: row.place,
    room: row.booking ? { id: row.booking.resource.id, name: row.booking.resource.name } : null,
    notes: row.notes,
    closedReason: row.closedReason,
    askedAt: row.createdAt.toISOString(),
    sessions: row.sessions.map((session) => ({ id: session.id, title: session.title, startsAt: session.startsAt.toISOString(), done: session.done })),
    fees: row.fees.map((fee) => ({
      id: fee.id,
      description: fee.description,
      amount: fee.amount,
      fund: fee.fund?.name ?? null,
      paidOn: fee.paidOn ? toIsoDate(fee.paidOn) : null,
      method: fee.method,
    })),
    totals: feeTotals(row.fees),
    entry: row.registerEntry,
    /** A first draft of the register entry, from what's known. */
    draftEntry: {
      on: row.startsAt ? toIsoDate(row.startsAt) : todayIso(),
      name: row.names,
      officiant: minister,
      details:
        row.kind === "BAPTISM"
          ? { dateOfBirth: null, parents: "", godparents: null, address: null }
          : row.kind === "WEDDING"
            ? { partyA: first ?? row.names, partyB: second ?? "", witnesses: null }
            : { dateOfDeath: null, age: null, disposal: null, restingPlace: null },
    },
    options: {
      ministers: ministers.map((person) => ({ id: person.id, name: nameOf(person) })).sort((a, b) => a.name.localeCompare(b.name)),
      rooms,
      funds,
    },
  };
}

export type OccasionFields = {
  names: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  preferredDates: string | null;
  notes: string | null;
  place: string | null;
  startsAt: string | null;
  durationMinutes: number;
  ministerId: string | null;
  roomId: string | null;
};

async function ministerClash(db: Pick<PrismaTransaction, "occasion">, id: string, ministerId: string, startsAt: Date, endsAt: Date) {
  const other = await db.occasion.findFirst({
    where: {
      id: { not: id },
      ministerId,
      status: { in: ["ENQUIRY", "BOOKED"] },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    include: { minister: { select: userSelect } },
  });
  if (other) {
    throw new ApiError(409, "minister_busy", `${nameOf(other.minister!)} is already down for the ${KIND_NOUNS[other.kind]} of ${other.names} then.`);
  }
}

/**
 * Saves the details and the booking. A date and a room hold the room through
 * Rooms and resources — pencilled in from the enquiry, so the church isn't
 * promised twice — and the minister can't be in two places at once.
 */
export async function updateOccasion(id: string, fields: OccasionFields, user: User) {
  const row = await findOccasion(id);
  if (row.status === "DECLINED" || row.status === "WITHDRAWN") throw new ApiError(409, "closed", "Open the request again first.");
  const startsAt = fields.startsAt ? new Date(fields.startsAt) : null;
  if (startsAt && Number.isNaN(startsAt.getTime())) throw new ApiError(400, "bad_time", "That isn't a time.");
  if (!Number.isInteger(fields.durationMinutes) || fields.durationMinutes < 15 || fields.durationMinutes > 600) {
    throw new ApiError(400, "bad_duration", "A service lasts between a quarter of an hour and ten hours.");
  }
  const endsAt = startsAt ? new Date(startsAt.getTime() + fields.durationMinutes * 60_000) : null;
  if (row.status === "BOOKED" && (!startsAt || !fields.ministerId)) throw new ApiError(400, "needs_booking", "A booked service needs its date, time and minister.");
  if (fields.ministerId && !(await prisma.user.findUnique({ where: { id: fields.ministerId }, select: { id: true } }))) {
    throw new ApiError(400, "bad_minister", "There's no such person.");
  }
  if (fields.ministerId && startsAt && endsAt) await ministerClash(prisma, id, fields.ministerId, startsAt, endsAt);

  // The room first: it's the clash most likely to stop the save, and `book`
  // has its own lock on the room.
  const previous = row.booking;
  let bookingId: string | null = previous?.id ?? null;
  const title = occasionTitle(row.kind, fields.names);
  if (fields.roomId && startsAt && endsAt) {
    const saved = await book({ resourceId: fields.roomId, title, startsAt, endsAt, byEmail: user.email }, previous?.id);
    bookingId = saved.booking.id;
  } else {
    // Let go of a room no longer wanted once the save has happened, not before.
    bookingId = null;
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (fields.ministerId && startsAt && endsAt) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${fields.ministerId}))`;
        await ministerClash(tx, id, fields.ministerId, startsAt, endsAt);
      }
      await tx.occasion.update({
        where: { id },
        data: {
          names: fields.names,
          contactName: fields.contactName,
          contactEmail: fields.contactEmail.toLowerCase(),
          contactPhone: fields.contactPhone,
          preferredDates: fields.preferredDates,
          notes: fields.notes,
          place: fields.place,
          startsAt,
          endsAt,
          ministerId: fields.ministerId,
          bookingId,
        },
      });
    });
  } catch (error) {
    // Put the room back as it was: the save didn't happen.
    if (previous && bookingId) {
      await book(
        { resourceId: previous.resourceId, title: previous.title, startsAt: previous.startsAt, endsAt: previous.endsAt, byEmail: user.email },
        previous.id,
      ).catch(() => undefined);
    } else if (!previous && bookingId) {
      await cancelBooking(bookingId).catch(() => undefined);
    }
    throw error;
  }
  if (previous && !bookingId) await cancelBooking(previous.id);
  await logAudit(user.email, "update", "occasion", id, null);
  return occasionDetail(id);
}

/** Moves a request on: booked, done, declined, withdrawn, or back. */
export async function moveOccasion(id: string, to: OccasionStatus, options: { reason: string | null; tell: boolean }, user: User) {
  const row = await findOccasion(id);
  const problem = moveProblem({ from: row.status, to, startsAt: row.startsAt, ministerId: row.ministerId, hasRegisterEntry: row.registerEntry !== null, now: new Date() });
  if (problem) throw new ApiError(409, "bad_move", problem);
  const closing = to === "DECLINED" || to === "WITHDRAWN";
  if (closing && row.booking) await cancelBooking(row.booking.id);
  await prisma.occasion.update({
    where: { id },
    data: { status: to, closedReason: closing ? options.reason : to === "ENQUIRY" ? null : row.closedReason, ...(closing ? { bookingId: null } : {}) },
  });
  await logAudit(user.email, "move", "occasion", id, to);

  if (to === "BOOKED" && options.tell && row.startsAt) {
    const noun = KIND_NOUNS[row.kind];
    const line = enquirerLine({ kind: row.kind, status: "BOOKED", startsAt: row.startsAt, place: row.place, minister: row.minister ? nameOf(row.minister) : null });
    await sendEmail(row.contactEmail, `Your ${noun} is booked`, line, "/occasions");
    if (row.enquirerId) await notifySubscribers({ title: `Your ${noun} is booked`, body: line, url: "/occasions" }, [row.enquirerId]);
  }
  return occasionDetail(id);
}

// -------------------------------------------------------------- sessions --

export async function addSession(id: string, input: { title: string; startsAt: string }, user: User) {
  await findOccasion(id);
  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) throw new ApiError(400, "bad_time", "That isn't a time.");
  await prisma.occasionSession.create({ data: { occasionId: id, title: input.title, startsAt } });
  await logAudit(user.email, "add-session", "occasion", id, null);
  return occasionDetail(id);
}

export async function changeSession(id: string, sessionId: string, change: { done: boolean } | { remove: true }) {
  const session = await prisma.occasionSession.findFirst({ where: { id: sessionId, occasionId: id }, select: { id: true } });
  if (!session) throw new ApiError(404, "not_found", "Not found");
  if ("remove" in change) await prisma.occasionSession.delete({ where: { id: sessionId } });
  else await prisma.occasionSession.update({ where: { id: sessionId }, data: { done: change.done } });
  return occasionDetail(id);
}

// ------------------------------------------------------------------ fees --

export async function addFee(id: string, input: { description: string; amount: number; fundId: string | null }, user: User) {
  await findOccasion(id);
  const problem = feeProblem(input);
  if (problem) throw new ApiError(400, "bad_fee", problem);
  await prisma.occasionFee.create({ data: { occasionId: id, description: input.description, amount: input.amount, fundId: input.fundId, recordedByEmail: user.email } });
  return occasionDetail(id);
}

/**
 * Marks a fee paid — a receipt in the accounts from then — or, to put right a
 * mistake, unpaid again, which the audit log records. A paid fee can't be
 * deleted.
 */
export async function changeFee(
  id: string,
  feeId: string,
  change: { paid: true; paidOn: IsoDate; method: GiftSource; fundId: string | null } | { paid: false } | { remove: true },
  user: User,
) {
  const fee = await prisma.occasionFee.findFirst({ where: { id: feeId, occasionId: id } });
  if (!fee) throw new ApiError(404, "not_found", "Not found");
  if ("remove" in change) {
    if (fee.paidOn) throw new ApiError(409, "paid", "A paid fee is in the accounts and can't be deleted. Mark it unpaid first if it was a mistake.");
    await prisma.occasionFee.delete({ where: { id: feeId } });
  } else if (change.paid) {
    if (change.paidOn > todayIso()) throw new ApiError(400, "future", "It can't be paid before today.");
    await prisma.occasionFee.update({ where: { id: feeId }, data: { paidOn: fromIsoDate(change.paidOn), method: change.method, fundId: change.fundId } });
    await logAudit(user.email, "fee-paid", "occasion", id, `${fee.description}: ${fee.amount}`);
  } else {
    await prisma.occasionFee.update({ where: { id: feeId }, data: { paidOn: null, method: null } });
    await logAudit(user.email, "fee-unpaid", "occasion", id, `${fee.description}: ${fee.amount}`);
  }
  return occasionDetail(id);
}

// ------------------------------------------------------------- registers --

const REGISTER_LOCK: Record<OccasionKind, number> = { BAPTISM: 720301, WEDDING: 720302, FUNERAL: 720303 };

/**
 * Makes a register entry — from a service that has happened, or on its own,
 * for entries being copied across from a paper book. Numbered under a lock
 * on the register, so two entries made together never share a number.
 */
export async function makeEntry(
  kind: OccasionKind,
  input: { on: IsoDate; name: string; officiant: string; details: RegisterDetails; occasionId: string | null },
  user: User,
) {
  const problem = entryProblem(kind, input, todayIso());
  if (problem) throw new ApiError(400, "bad_entry", problem);
  const entry = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${REGISTER_LOCK[kind]})`;
    if (input.occasionId) {
      const occasion = await tx.occasion.findUnique({ where: { id: input.occasionId }, include: { registerEntry: { select: { id: true } } } });
      if (!occasion || occasion.kind !== kind) throw new ApiError(404, "not_found", "Not found");
      if (occasion.status !== "DONE") throw new ApiError(409, "not_done", "Mark the service done first.");
      if (occasion.registerEntry) throw new ApiError(409, "already_entered", "It's already in the register.");
    }
    const [settings, highest] = await Promise.all([
      tx.registerSettings.findUnique({ where: { kind } }),
      tx.registerEntry.aggregate({ where: { kind }, _max: { number: true } }),
    ]);
    const number = nextRegisterNumber(settings?.nextNumber ?? 1, highest._max.number ?? 0);
    const created = await tx.registerEntry.create({
      data: {
        kind,
        number,
        occasionId: input.occasionId,
        on: fromIsoDate(input.on),
        name: input.name,
        officiant: input.officiant,
        details: input.details as Prisma.InputJsonValue,
        recordedByEmail: user.email,
        recordedByName: nameOf(user),
      },
    });
    await tx.registerSettings.upsert({ where: { kind }, create: { kind, nextNumber: number + 1 }, update: { nextNumber: number + 1 } });
    return created;
  });
  await logAudit(user.email, "create", "register-entry", entry.id, `${REGISTER_NAMES[kind]}, entry ${entry.number}`);
  return { id: entry.id, number: entry.number };
}

export async function register(kind: OccasionKind) {
  const [entries, settings, highest] = await Promise.all([
    prisma.registerEntry.findMany({ where: { kind }, include: { notes: { orderBy: { createdAt: "asc" } } }, orderBy: { number: "asc" } }),
    prisma.registerSettings.findUnique({ where: { kind } }),
    prisma.registerEntry.aggregate({ where: { kind }, _max: { number: true } }),
  ]);
  return {
    kind,
    nextNumber: nextRegisterNumber(settings?.nextNumber ?? 1, highest._max.number ?? 0),
    entries: entries.map((entry) => ({
      id: entry.id,
      number: entry.number,
      on: toIsoDate(entry.on),
      name: entry.name,
      officiant: entry.officiant,
      details: entry.details as RegisterDetails,
      occasionId: entry.occasionId,
      recordedBy: entry.recordedByName,
      notes: entry.notes.map((note) => ({ id: note.id, body: note.body, by: note.byName, at: note.createdAt.toISOString() })),
    })),
  };
}

export async function registerAsCsv(kind: OccasionKind): Promise<string> {
  const { entries } = await register(kind);
  return registerCsv(
    kind,
    entries.map((entry) => ({ ...entry, notes: entry.notes.map((note) => note.body) })),
  );
}

export async function addRegisterNote(entryId: string, body: string, user: User) {
  const entry = await prisma.registerEntry.findUnique({ where: { id: entryId }, select: { id: true, kind: true, number: true } });
  if (!entry) throw new ApiError(404, "not_found", "Not found");
  await prisma.registerNote.create({ data: { entryId, body, byEmail: user.email, byName: nameOf(user) } });
  await logAudit(user.email, "note", "register-entry", entryId, `${REGISTER_NAMES[entry.kind]}, entry ${entry.number}`);
  return register(entry.kind);
}

export async function setNextNumber(kind: OccasionKind, next: number, user: User) {
  const highest = (await prisma.registerEntry.aggregate({ where: { kind }, _max: { number: true } }))._max.number ?? 0;
  const problem = registerNumberProblem(next, highest);
  if (problem) throw new ApiError(400, "bad_number", problem);
  await prisma.registerSettings.upsert({ where: { kind }, create: { kind, nextNumber: next, updatedByEmail: user.email }, update: { nextNumber: next, updatedByEmail: user.email } });
  await logAudit(user.email, "renumber", "register", kind, String(next));
  return register(kind);
}

export async function entryForCertificate(entryId: string) {
  const entry = await prisma.registerEntry.findUnique({ where: { id: entryId } });
  if (!entry) throw new ApiError(404, "not_found", "Not found");
  return { kind: entry.kind, number: entry.number, on: toIsoDate(entry.on), name: entry.name, officiant: entry.officiant };
}

// ---------------------------------------------------------- their data --

/** For a member's own download: what they asked for, and where it got to. Not the church's notes. */
export async function occasionsExport(userId: string) {
  const rows = await prisma.occasion.findMany({
    where: { enquirerId: userId },
    select: { kind: true, names: true, status: true, createdAt: true, startsAt: true, contactEmail: true, contactPhone: true, preferredDates: true, message: true },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => ({
    kind: KIND_NOUNS[row.kind],
    names: row.names,
    status: row.status.toLowerCase(),
    asked: row.createdAt.toISOString(),
    date: row.startsAt?.toISOString() ?? null,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    preferredDates: row.preferredDates,
    message: row.message,
  }));
}
