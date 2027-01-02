import type { DepositState, GiftSource, HireStatus, User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { addIsoDays, fromIsoDate, toIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { formatMoney } from "@/lib/giving";
import {
  buildSessions,
  busySpans,
  depositProblem,
  durationLabel,
  invoiceProblem,
  invoiceReference,
  keyOverdue,
  minutesOf,
  moveProblem,
  quote,
  rateFor,
  sessionProblem,
  type SessionAsk,
  type Span,
} from "@/lib/hire";
import { notifySubscribers } from "@/lib/push";
import { book, cancelBooking } from "@/lib/resources-query";

/**
 * The database side of hiring out rooms. The rules are in lib/hire.ts.
 *
 * Enquiries don't hold the room: anybody can send one, and a form that
 * blocks the hall would be a way to block it. Confirming holds every date
 * through Rooms and resources, all or none.
 */

const INVOICE_LOCK = 720_401;

const adminUrl = (id: string) => `/admin/hire/${id}`;
const pounds = (pence: number) => formatMoney(pence, "GBP", "en-GB");

/** "Tuesday 2 March 2027, 19:00–21:00", in the zone the hire was asked in. */
export function sessionLine(span: Span, timeZone: string): string {
  const part = (options: Intl.DateTimeFormatOptions, at = span.startsAt) => at.toLocaleString("en-GB", { timeZone, ...options });
  const clock = (at: Date) => part({ hour: "2-digit", minute: "2-digit", hour12: false }, at);
  return `${part({ weekday: "long" })} ${part({ day: "numeric" })} ${part({ month: "long" })} ${part({ year: "numeric" })}, ${clock(span.startsAt)}–${clock(span.endsAt)}`;
}

async function managerIds(): Promise<string[]> {
  const rows = await prisma.user.findMany({
    where: {
      OR: [
        { role: "ADMIN" },
        { groupAssignments: { some: { categoryId: null, seriesId: null, group: { capabilities: { has: "manage_hire" } } } } },
      ],
    },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

// ----------------------------------------------------------------- public --

/** The rooms offered, with their prices. */
export async function hireRooms() {
  const rows = await prisma.hireRoom.findMany({
    where: { resource: { active: true } },
    include: { resource: { select: { id: true, name: true, capacity: true, position: true } } },
  });
  return rows
    .sort((a, b) => a.resource.position - b.resource.position)
    .map((row) => ({
      id: row.resource.id,
      name: row.resource.name,
      capacity: row.resource.capacity,
      hourlyRate: row.hourlyRate,
      communityRate: row.communityRate,
      deposit: row.deposit,
      blurb: row.blurb,
    }));
}

/**
 * When each offered room is taken, a week from `from`: times only. A little
 * either side, so the browser can lay the week out in its own zone.
 */
export async function availability(from: IsoDate) {
  const start = new Date(fromIsoDate(from).getTime() - 14 * 3_600_000);
  const end = new Date(fromIsoDate(addIsoDays(from, 7)).getTime() + 14 * 3_600_000);
  const rooms = await hireRooms();
  const bookings = await prisma.resourceBooking.findMany({
    where: { resourceId: { in: rooms.map((room) => room.id) }, startsAt: { lt: end }, endsAt: { gt: start } },
    select: { resourceId: true, startsAt: true, endsAt: true },
  });
  return rooms.map((room) => ({
    id: room.id,
    busy: busySpans(
      bookings.filter((booking) => booking.resourceId === room.id),
      start,
      end,
    ),
  }));
}

export type HireEnquiry = {
  resourceId: string;
  organisation: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  claimsCommunity: boolean;
  purpose: string;
  expected: number | null;
  message: string | null;
  ask: SessionAsk;
  timeZone: string;
};

export async function enquire(input: HireEnquiry) {
  const room = await prisma.hireRoom.findFirst({ where: { resourceId: input.resourceId, resource: { active: true } }, include: { resource: true } });
  if (!room) throw new ApiError(400, "bad_room", "That room isn't offered for hire.");
  const problem = sessionProblem(input.ask, todayIso());
  if (problem) throw new ApiError(400, "bad_time", problem);
  const sessions = buildSessions(input.ask, input.timeZone);
  const hire = await prisma.hire.create({
    data: {
      resourceId: input.resourceId,
      organisation: input.organisation,
      contactName: input.contactName,
      contactEmail: input.contactEmail.toLowerCase(),
      contactPhone: input.contactPhone,
      claimsCommunity: input.claimsCommunity,
      purpose: input.purpose,
      expected: input.expected,
      message: input.message,
      agreedTermsAt: new Date(),
      timeZone: input.timeZone,
      deposit: room.deposit,
      sessions: { create: sessions },
    },
  });
  const when = sessions.length === 1 ? sessionLine(sessions[0], input.timeZone) : `${sessions.length} weeks from ${sessionLine(sessions[0], input.timeZone)}`;
  await notifySubscribers({ title: `Hire enquiry: ${room.resource.name}`, body: `${input.organisation}, ${when}.`, url: adminUrl(hire.id) }, await managerIds());
  await sendEmail(
    input.contactEmail,
    `Your enquiry about hiring ${room.resource.name}`,
    `Thank you for asking about ${room.resource.name} for ${when}. This isn't a booking yet: we'll check the dates and be in touch to confirm, with the price.`,
  );
  return { id: hire.id };
}

// ------------------------------------------------------------------ admin --

const hireInclude = {
  resource: { select: { id: true, name: true } },
  hirer: { select: { id: true, name: true, community: true } },
  sessions: { orderBy: { startsAt: "asc" as const } },
  fund: { select: { name: true } },
};

export async function hireList() {
  const now = new Date();
  const [hires, keys] = await Promise.all([
    prisma.hire.findMany({ include: hireInclude, orderBy: { createdAt: "desc" } }),
    keyList(),
  ]);
  return {
    hires: hires.map((hire) => {
      const next = hire.sessions.find((session) => session.endsAt > now) ?? null;
      const price = hire.rate === null ? null : quote(hire.sessions, hire.rate);
      return {
        id: hire.id,
        status: hire.status,
        organisation: hire.hirer?.name ?? hire.organisation,
        room: hire.resource.name,
        sessions: hire.sessions.length,
        first: hire.sessions[0]?.startsAt.toISOString() ?? null,
        next: next?.startsAt.toISOString() ?? null,
        price,
        invoice: hire.invoiceNumber === null ? null : invoiceReference(hire.invoiceNumber),
        owed: hire.invoiceAmount !== null && !hire.paidOn ? hire.invoiceAmount : 0,
        depositState: hire.depositState,
        askedAt: hire.createdAt.toISOString(),
      };
    }),
    depositsHeld: hires.filter((hire) => hire.depositState === "HELD").reduce((sum, hire) => sum + hire.deposit, 0),
    keysOverdue: keys.filter((key) => key.overdue).map((key) => ({ label: key.label, holder: key.holder })),
  };
}

async function findHire(id: string) {
  const hire = await prisma.hire.findUnique({ where: { id }, include: { ...hireInclude, sessions: { orderBy: { startsAt: "asc" }, include: { booking: { select: { id: true } } } } } });
  if (!hire) throw new ApiError(404, "not_found", "Not found");
  return hire;
}

export async function hireDetail(id: string) {
  const hire = await findHire(id);
  const [room, rooms, funds, hirers] = await Promise.all([
    prisma.hireRoom.findUnique({ where: { resourceId: hire.resourceId } }),
    hireRooms(),
    prisma.givingFund.findMany({ where: { active: true }, select: { id: true, name: true, restricted: true }, orderBy: { position: "asc" } }),
    prisma.hirer.findMany({ select: { id: true, name: true, contactEmail: true, community: true }, orderBy: { name: "asc" } }),
  ]);
  const community = hire.hirer?.community ?? hire.claimsCommunity;
  const minutes = hire.sessions.reduce((sum, session) => sum + minutesOf(session), 0);
  return {
    id: hire.id,
    status: hire.status,
    organisation: hire.organisation,
    contactName: hire.contactName,
    contactEmail: hire.contactEmail,
    contactPhone: hire.contactPhone,
    claimsCommunity: hire.claimsCommunity,
    purpose: hire.purpose,
    expected: hire.expected,
    message: hire.message,
    agreedTermsAt: hire.agreedTermsAt.toISOString(),
    timeZone: hire.timeZone,
    room: hire.resource,
    hirer: hire.hirer,
    rate: hire.rate,
    suggestedRate: room ? rateFor(room, community) : null,
    rates: room ? { hourlyRate: room.hourlyRate, communityRate: room.communityRate } : null,
    deposit: hire.deposit,
    depositState: hire.depositState,
    depositPaidOn: hire.depositPaidOn ? toIsoDate(hire.depositPaidOn) : null,
    depositSettledOn: hire.depositSettledOn ? toIsoDate(hire.depositSettledOn) : null,
    depositNote: hire.depositNote,
    fundId: hire.fundId,
    fund: hire.fund?.name ?? null,
    invoice: hire.invoiceNumber === null ? null : invoiceReference(hire.invoiceNumber),
    invoiceAmount: hire.invoiceAmount,
    invoicedOn: hire.invoicedOn ? toIsoDate(hire.invoicedOn) : null,
    paidOn: hire.paidOn ? toIsoDate(hire.paidOn) : null,
    method: hire.method,
    closedReason: hire.closedReason,
    notes: hire.notes,
    sessions: hire.sessions.map((session) => ({
      id: session.id,
      startsAt: session.startsAt.toISOString(),
      endsAt: session.endsAt.toISOString(),
      line: sessionLine(session, hire.timeZone),
      held: session.booking !== null,
    })),
    minutes,
    duration: durationLabel(minutes),
    price: hire.rate === null ? null : quote(hire.sessions, hire.rate),
    askedAt: hire.createdAt.toISOString(),
    options: { rooms, funds, hirers },
  };
}

/** The rate, deposit, fund, notes — and the room, while it's still an enquiry. */
export async function updateHire(
  id: string,
  fields: { rate: number | null; deposit: number; fundId: string | null; notes: string | null; resourceId: string },
  user: User,
) {
  const hire = await findHire(id);
  if (fields.rate !== null && (!Number.isInteger(fields.rate) || fields.rate < 0 || fields.rate > 1_000_000)) throw new ApiError(400, "bad_rate", "That isn't a rate.");
  if (!Number.isInteger(fields.deposit) || fields.deposit < 0 || fields.deposit > 10_000_000) throw new ApiError(400, "bad_deposit", "That isn't a deposit.");
  const invoiced = hire.invoiceNumber !== null;
  if (invoiced && fields.rate !== hire.rate) throw new ApiError(409, "invoiced", "It's been invoiced: the rate can't change now.");
  if (hire.depositState !== "NONE" && fields.deposit !== hire.deposit) throw new ApiError(409, "deposit_taken", "The deposit has been taken: its amount can't change now.");
  if (fields.resourceId !== hire.resourceId) {
    if (hire.status !== "ENQUIRY") throw new ApiError(409, "not_enquiry", "The room can only change while it's an enquiry.");
    if (!(await prisma.hireRoom.findFirst({ where: { resourceId: fields.resourceId, resource: { active: true } } }))) {
      throw new ApiError(400, "bad_room", "That room isn't offered for hire.");
    }
  }
  await prisma.hire.update({ where: { id }, data: fields });
  await logAudit(user.email, "update", "hire", id, null);
  return hireDetail(id);
}

/** Ties the hire to a regular hirer — one already known, or a new one made from the enquiry. */
export async function setHirer(id: string, change: { hirerId: string } | { create: true } | { hirerId: null }) {
  const hire = await findHire(id);
  let hirerId: string | null;
  if ("create" in change) {
    const created = await prisma.hirer.create({
      data: {
        name: hire.organisation,
        contactName: hire.contactName,
        contactEmail: hire.contactEmail,
        contactPhone: hire.contactPhone,
        community: hire.claimsCommunity,
      },
    });
    hirerId = created.id;
  } else {
    hirerId = change.hirerId;
    if (hirerId && !(await prisma.hirer.findUnique({ where: { id: hirerId }, select: { id: true } }))) throw new ApiError(404, "not_found", "There's no such hirer.");
  }
  await prisma.hire.update({ where: { id }, data: { hirerId } });
  return hireDetail(id);
}

/**
 * Holds every session's room, or none: if any date clashes, the ones just
 * held are let go again and the refusal names the clashing dates.
 */
async function holdAll(hire: { organisation: string; timeZone: string; resourceId: string }, sessions: { id: string; startsAt: Date; endsAt: Date }[], byEmail: string) {
  const held: { sessionId: string; bookingId: string }[] = [];
  const clashes: string[] = [];
  for (const session of sessions) {
    try {
      const saved = await book({ resourceId: hire.resourceId, title: `Hire: ${hire.organisation}`, startsAt: session.startsAt, endsAt: session.endsAt, byEmail });
      held.push({ sessionId: session.id, bookingId: saved.booking.id });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) clashes.push(`${sessionLine(session, hire.timeZone)} (${error.message})`);
      else {
        clashes.push(sessionLine(session, hire.timeZone));
        if (!(error instanceof ApiError)) throw error;
      }
    }
  }
  if (clashes.length > 0) {
    for (const hold of held) await cancelBooking(hold.bookingId).catch(() => undefined);
    throw new ApiError(409, "double_booked", `Those dates can't all be held. ${clashes.join("; ")}. Take those dates off, or move them, and try again.`);
  }
  for (const hold of held) await prisma.hireSession.update({ where: { id: hold.sessionId }, data: { bookingId: hold.bookingId } });
}

/** Lets go of the room for every session that hasn't finished. */
async function releaseAll(sessions: { endsAt: Date; bookingId: string | null }[]) {
  const now = new Date();
  for (const session of sessions) {
    if (session.bookingId && session.endsAt > now) await cancelBooking(session.bookingId).catch(() => undefined);
  }
}

export async function moveHire(id: string, to: HireStatus, options: { reason: string | null; tell: boolean }, user: User) {
  const hire = await findHire(id);
  const problem = moveProblem({ from: hire.status, to, rate: hire.rate, sessions: hire.sessions.length, invoiced: hire.invoiceNumber !== null });
  if (problem) throw new ApiError(409, "bad_move", problem);
  if (to === "CONFIRMED") await holdAll(hire, hire.sessions.filter((session) => !session.bookingId), user.email);
  if (to === "DECLINED" || to === "CANCELLED") await releaseAll(hire.sessions);
  await prisma.hire.update({
    where: { id },
    data: { status: to, closedReason: to === "DECLINED" || to === "CANCELLED" ? options.reason : to === "ENQUIRY" ? null : hire.closedReason },
  });
  await logAudit(user.email, "move", "hire", id, to);

  if (options.tell && (to === "CONFIRMED" || to === "DECLINED" || to === "CANCELLED")) {
    const fresh = await findHire(id);
    const dates = fresh.sessions.map((session) => `- ${sessionLine(session, fresh.timeZone)}`).join("\n");
    const subject = to === "CONFIRMED" ? `${fresh.resource.name} is booked` : `Your hire of ${fresh.resource.name}`;
    const body =
      to === "CONFIRMED"
        ? `Your hire of ${fresh.resource.name} is confirmed for:\n${dates}\n\nThe price is ${pounds(quote(fresh.sessions, fresh.rate!))}` +
          `${fresh.deposit > 0 ? `, with a deposit of ${pounds(fresh.deposit)}, returned after the hire if all is well` : ""}. An invoice will follow.`
        : to === "DECLINED"
          ? `We're sorry: we can't offer ${fresh.resource.name} for the dates you asked for.${options.reason ? ` ${options.reason}` : ""}`
          : `Your hire of ${fresh.resource.name} has been cancelled.${options.reason ? ` ${options.reason}` : ""}`;
    await sendEmail(fresh.contactEmail, subject, body);
  }
  return hireDetail(id);
}

export async function addSessions(id: string, ask: SessionAsk, timeZone: string, user: User) {
  const hire = await findHire(id);
  if (hire.invoiceNumber !== null) throw new ApiError(409, "invoiced", "It's been invoiced: the dates can't change now.");
  if (hire.status === "DECLINED" || hire.status === "CANCELLED") throw new ApiError(409, "closed", "Open it again first.");
  const problem = sessionProblem(ask, todayIso());
  if (problem) throw new ApiError(400, "bad_time", problem);
  const created = await prisma.$transaction(buildSessions(ask, timeZone).map((span) => prisma.hireSession.create({ data: { hireId: id, ...span } })));
  if (hire.status === "CONFIRMED") {
    try {
      await holdAll(hire, created, user.email);
    } catch (error) {
      await prisma.hireSession.deleteMany({ where: { id: { in: created.map((session) => session.id) } } });
      throw error;
    }
  }
  await logAudit(user.email, "add-dates", "hire", id, String(created.length));
  return hireDetail(id);
}

export async function removeSession(id: string, sessionId: string, user: User) {
  const hire = await findHire(id);
  if (hire.invoiceNumber !== null) throw new ApiError(409, "invoiced", "It's been invoiced: the dates can't change now.");
  const session = hire.sessions.find((row) => row.id === sessionId);
  if (!session) throw new ApiError(404, "not_found", "Not found");
  if (session.bookingId) await cancelBooking(session.bookingId);
  await prisma.hireSession.delete({ where: { id: sessionId } });
  await logAudit(user.email, "remove-date", "hire", id, null);
  return hireDetail(id);
}

// ---------------------------------------------------------------- money --

/** Raises the invoice: numbered under a lock, the amount fixed from the dates and rate as they stand. */
export async function raiseInvoice(id: string, options: { send: boolean }, user: User) {
  const number = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${INVOICE_LOCK})`;
    const hire = await tx.hire.findUnique({ where: { id }, include: { sessions: true } });
    if (!hire) throw new ApiError(404, "not_found", "Not found");
    const problem = invoiceProblem({ status: hire.status, rate: hire.rate, invoiced: hire.invoiceNumber !== null, sessions: hire.sessions.length });
    if (problem) throw new ApiError(409, "bad_invoice", problem);
    const settings = await tx.hireSettings.upsert({ where: { id: "hire" }, create: {}, update: {} });
    const highest = (await tx.hire.aggregate({ _max: { invoiceNumber: true } }))._max.invoiceNumber ?? 0;
    const next = Math.max(settings.nextInvoiceNumber, highest + 1);
    await tx.hire.update({
      where: { id },
      data: { invoiceNumber: next, invoiceAmount: quote(hire.sessions, hire.rate!), invoicedOn: fromIsoDate(todayIso()) },
    });
    await tx.hireSettings.update({ where: { id: "hire" }, data: { nextInvoiceNumber: next + 1 } });
    return next;
  });
  await logAudit(user.email, "invoice", "hire", id, invoiceReference(number));
  if (options.send) {
    const hire = await findHire(id);
    const settings = await prisma.hireSettings.findUnique({ where: { id: "hire" } });
    await sendEmail(
      hire.contactEmail,
      `Invoice ${invoiceReference(number)}: hire of ${hire.resource.name}`,
      `Invoice ${invoiceReference(number)} for the hire of ${hire.resource.name}: ${pounds(hire.invoiceAmount!)}.` +
        `${settings?.paymentDetails ? `\n\nTo pay:\n${settings.paymentDetails}` : ""}\n\nPlease give ${invoiceReference(number)} as the reference.`,
    );
  }
  return hireDetail(id);
}

export async function payInvoice(id: string, change: { paid: true; paidOn: IsoDate; method: GiftSource } | { paid: false }, user: User) {
  const hire = await findHire(id);
  if (hire.invoiceNumber === null) throw new ApiError(409, "not_invoiced", "Raise the invoice first.");
  if (change.paid) {
    if (change.paidOn > todayIso()) throw new ApiError(400, "future", "It can't be paid before today.");
    await prisma.hire.update({ where: { id }, data: { paidOn: fromIsoDate(change.paidOn), method: change.method } });
    await logAudit(user.email, "invoice-paid", "hire", id, invoiceReference(hire.invoiceNumber));
  } else {
    await prisma.hire.update({ where: { id }, data: { paidOn: null, method: null } });
    await logAudit(user.email, "invoice-unpaid", "hire", id, invoiceReference(hire.invoiceNumber));
  }
  return hireDetail(id);
}

export async function moveDeposit(id: string, change: { to: DepositState; on: IsoDate | null; note: string | null }, user: User) {
  const hire = await findHire(id);
  const paidOn = hire.depositPaidOn ? toIsoDate(hire.depositPaidOn) : null;
  const problem = depositProblem({ from: hire.depositState, to: change.to, amount: hire.deposit, on: change.on, paidOn, note: change.note, today: todayIso() });
  if (problem) throw new ApiError(400, "bad_deposit", problem);
  const on = change.on ? fromIsoDate(change.on) : null;
  const data =
    change.to === "NONE"
      ? { depositState: change.to, depositPaidOn: null, depositSettledOn: null, depositNote: null }
      : change.to === "HELD"
        ? hire.depositState === "NONE"
          ? { depositState: change.to, depositPaidOn: on }
          : { depositState: change.to, depositSettledOn: null, depositNote: null }
        : { depositState: change.to, depositSettledOn: on, depositNote: change.note };
  await prisma.hire.update({ where: { id }, data });
  await logAudit(user.email, "deposit", "hire", id, `${hire.depositState} → ${change.to}`);
  return hireDetail(id);
}

/** What the printed invoice and agreement carry. */
export async function hirePaper(id: string) {
  const hire = await findHire(id);
  const settings = await prisma.hireSettings.findUnique({ where: { id: "hire" } });
  return {
    organisation: hire.hirer?.name ?? hire.organisation,
    contactName: hire.contactName,
    contactEmail: hire.contactEmail,
    contactPhone: hire.contactPhone,
    purpose: hire.purpose,
    expected: hire.expected,
    room: hire.resource.name,
    sessions: hire.sessions.map((session) => ({ line: sessionLine(session, hire.timeZone), duration: durationLabel(minutesOf(session)) })),
    duration: durationLabel(hire.sessions.reduce((sum, session) => sum + minutesOf(session), 0)),
    rate: hire.rate,
    deposit: hire.deposit,
    invoice: hire.invoiceNumber === null ? null : invoiceReference(hire.invoiceNumber),
    invoiceAmount: hire.invoiceAmount,
    invoicedOn: hire.invoicedOn ? toIsoDate(hire.invoicedOn) : null,
    paidOn: hire.paidOn ? toIsoDate(hire.paidOn) : null,
    agreedTermsAt: hire.agreedTermsAt.toISOString(),
    agreement: settings?.agreement ?? "",
    paymentDetails: settings?.paymentDetails ?? null,
  };
}

// -------------------------------------------------------------- settings --

export async function hireSettings() {
  const [settings, resources, prices] = await Promise.all([
    prisma.hireSettings.findUnique({ where: { id: "hire" } }),
    prisma.resource.findMany({ where: { active: true, kind: "ROOM" }, select: { id: true, name: true }, orderBy: { position: "asc" } }),
    prisma.hireRoom.findMany(),
  ]);
  return {
    agreement: settings?.agreement ?? "",
    paymentDetails: settings?.paymentDetails ?? "",
    rooms: resources.map((resource) => {
      const price = prices.find((row) => row.resourceId === resource.id);
      return {
        resourceId: resource.id,
        name: resource.name,
        offered: Boolean(price),
        hourlyRate: price?.hourlyRate ?? 0,
        communityRate: price?.communityRate ?? 0,
        deposit: price?.deposit ?? 0,
        blurb: price?.blurb ?? "",
      };
    }),
  };
}

export async function saveHireSettings(
  input: {
    agreement: string;
    paymentDetails: string | null;
    rooms: { resourceId: string; offered: boolean; hourlyRate: number; communityRate: number; deposit: number; blurb: string | null }[];
  },
  user: User,
) {
  for (const room of input.rooms.filter((row) => row.offered)) {
    if (room.communityRate > room.hourlyRate) throw new ApiError(400, "bad_rates", "The community rate can't be more than the usual one.");
  }
  await prisma.$transaction([
    prisma.hireSettings.upsert({
      where: { id: "hire" },
      create: { agreement: input.agreement, paymentDetails: input.paymentDetails },
      update: { agreement: input.agreement, paymentDetails: input.paymentDetails },
    }),
    ...input.rooms.map((room) =>
      room.offered
        ? prisma.hireRoom.upsert({
            where: { resourceId: room.resourceId },
            create: { resourceId: room.resourceId, hourlyRate: room.hourlyRate, communityRate: room.communityRate, deposit: room.deposit, blurb: room.blurb },
            update: { hourlyRate: room.hourlyRate, communityRate: room.communityRate, deposit: room.deposit, blurb: room.blurb },
          })
        : prisma.hireRoom.deleteMany({ where: { resourceId: room.resourceId } }),
    ),
  ]);
  await logAudit(user.email, "settings", "hire", "hire", null);
  return hireSettings();
}

// ---------------------------------------------------- hirers and keys --

export async function hirerList() {
  const now = new Date();
  const rows = await prisma.hirer.findMany({
    include: { hires: { where: { status: "CONFIRMED" }, select: { sessions: { select: { startsAt: true, endsAt: true } } } }, keys: { select: { label: true } } },
    orderBy: { name: "asc" },
  });
  return rows.map((row) => {
    const sessions = row.hires.flatMap((hire) => hire.sessions);
    const next = sessions.filter((session) => session.endsAt > now).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];
    return {
      id: row.id,
      name: row.name,
      contactName: row.contactName,
      contactEmail: row.contactEmail,
      contactPhone: row.contactPhone,
      community: row.community,
      notes: row.notes,
      hires: row.hires.length,
      next: next?.startsAt.toISOString() ?? null,
      keys: row.keys.map((key) => key.label),
    };
  });
}

export type HirerFields = { name: string; contactName: string; contactEmail: string; contactPhone: string | null; community: boolean; notes: string | null };

export async function saveHirer(id: string | null, fields: HirerFields, user: User) {
  const data = { ...fields, contactEmail: fields.contactEmail.toLowerCase() };
  const saved = id ? await prisma.hirer.update({ where: { id }, data }) : await prisma.hirer.create({ data });
  await logAudit(user.email, id ? "update" : "create", "hirer", saved.id, null);
  return hirerList();
}

export async function keyList() {
  const now = new Date();
  const keys = await prisma.hireKey.findMany({
    include: {
      hirer: {
        select: { id: true, name: true, hires: { where: { status: "CONFIRMED" }, select: { sessions: { select: { endsAt: true } } } } },
      },
    },
    orderBy: { label: "asc" },
  });
  return keys.map((key) => {
    const ends = key.hirer?.hires.flatMap((hire) => hire.sessions.map((session) => session.endsAt)) ?? [];
    const lastEnd = ends.filter((end) => end <= now).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    return {
      id: key.id,
      label: key.label,
      hirerId: key.hirer?.id ?? null,
      holder: key.hirer?.name ?? key.holderName ?? null,
      holderName: key.holderName,
      since: key.since ? toIsoDate(key.since) : null,
      notes: key.notes,
      overdue: key.hirer ? keyOverdue({ lastEnd, hasFuture: ends.some((end) => end > now), now }) : false,
    };
  });
}

export type KeyFields = { label: string; hirerId: string | null; holderName: string | null; since: IsoDate | null; notes: string | null };

/** Adds a key, or says who has it now. Giving it to nobody is it coming back. */
export async function saveKey(id: string | null, fields: KeyFields, user: User) {
  if (fields.hirerId && fields.holderName) throw new ApiError(400, "two_holders", "A key is with one holder: a hirer or a named person.");
  const held = fields.hirerId || fields.holderName;
  const data = { ...fields, since: held && fields.since ? fromIsoDate(fields.since) : held ? fromIsoDate(todayIso()) : null };
  try {
    if (id) await prisma.hireKey.update({ where: { id }, data });
    else await prisma.hireKey.create({ data });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") throw new ApiError(409, "duplicate", "There's already a key called that.");
    throw error;
  }
  await logAudit(user.email, id ? "update" : "create", "hire-key", fields.label, held ? "given" : "back");
  return keyList();
}

export async function deleteKey(id: string, user: User) {
  const key = await prisma.hireKey.findUnique({ where: { id } });
  if (!key) throw new ApiError(404, "not_found", "Not found");
  await prisma.hireKey.delete({ where: { id } });
  await logAudit(user.email, "delete", "hire-key", key.label, null);
  return keyList();
}
