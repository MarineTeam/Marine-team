import type { CheckinCallReason, Prisma, User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { getBranding } from "@/lib/branding";
import { toIsoDate, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import {
  agoLabel,
  callAgain,
  callMessages,
  callState,
  firstName,
  placeOf,
  reachedSummary,
  reasonLine,
  type Reached,
} from "@/lib/checkin-calls";
import { notifyUrgently } from "@/lib/push";
import { normalizePhone } from "@/lib/sms";
import { sendSms, smsConfig } from "@/lib/sms-send";

/**
 * The database side of calling a child's grown-ups. Who they are is read from
 * the household at the moment of calling, with the same rule check-in uses to
 * decide who may collect: an active adult of the child's household.
 */

const recordInclude = {
  session: { select: { id: true, name: true, room: true, closedAt: true } },
  child: { select: { id: true, displayName: true, householdId: true } },
} as const;

/** The adults of a household, with whatever account and number they gave. */
async function grownUps(householdId: string | null) {
  if (!householdId) return [];
  return prisma.person.findMany({
    where: { householdId, householdRole: "ADULT", active: true, deletedAt: null },
    select: { id: true, displayName: true, user: { select: { id: true, phone: true, smsOptIn: true } } },
    orderBy: { displayName: "asc" },
  });
}

/** Sends a call to every grown-up, by every way they can be reached. Never throws for one failed channel. */
async function deliver(input: {
  callId: string;
  session: { name: string; room: string | null };
  childName: string;
  code: string;
  reason: CheckinCallReason;
  people: Awaited<ReturnType<typeof grownUps>>;
}): Promise<Reached[]> {
  const branding = await getBranding();
  const messages = callMessages({ church: branding.name, session: input.session, childName: input.childName, code: input.code, reason: input.reason });
  const withAccounts = input.people.filter((person) => person.user);
  const pushed = await notifyUrgently(
    { title: messages.title, body: messages.body, url: `/checkin/calls/${input.callId}` },
    withAccounts.map((person) => person.user!.id),
  ).catch(() => new Map<string, number>());

  const sms = smsConfig();
  return Promise.all(
    input.people.map(async (person): Promise<Reached> => {
      const notified = person.user ? (pushed.get(person.user.id) ?? 0) > 0 : false;
      const phone = person.user?.smsOptIn ? normalizePhone(person.user.phone) : null;
      if (!sms || !phone) return { name: person.displayName, notified, text: "none" };
      try {
        await sendSms(sms, phone, messages.sms);
        return { name: person.displayName, notified, text: "sent" };
      } catch {
        return { name: person.displayName, notified, text: "failed" };
      }
    }),
  );
}

/**
 * Calls for a child's grown-ups, or calls again. One open call per child: a
 * second press within a couple of minutes is refused with how long to wait,
 * and after that re-sends the same call. Serialized on the child's record so
 * two leaders pressing together send once.
 */
export async function callParent(input: { sessionId: string; childId: string; reason: CheckinCallReason; byEmail: string }) {
  const now = new Date();
  const claimed = await prisma.$transaction(async (tx) => {
    const record = await tx.checkinRecord.findUnique({
      where: { sessionId_childId: { sessionId: input.sessionId, childId: input.childId } },
      include: recordInclude,
    });
    if (!record) throw new ApiError(404, "not_found", "That child isn't signed into this room.");
    await tx.$queryRaw`SELECT id FROM "CheckinRecord" WHERE id = ${record.id} FOR UPDATE`;
    if (record.session.closedAt) throw new ApiError(409, "closed", "This room has been closed.");
    if (record.checkedOutAt) throw new ApiError(409, "collected", "They've already been collected.");

    const open = await tx.checkinCall.findFirst({ where: { recordId: record.id, clearedAt: null }, orderBy: { createdAt: "desc" } });
    if (open) {
      const again = callAgain(open.lastSentAt, now);
      if (!again.ok) {
        throw new ApiError(409, "too_soon", `You called ${agoLabel(open.lastSentAt, now)}. Give them a moment — you can call again in ${again.waitSeconds} seconds.`);
      }
      const call = await tx.checkinCall.update({
        where: { id: open.id },
        data: { reason: input.reason, sends: { increment: 1 }, lastSentAt: now, sentByEmail: input.byEmail },
      });
      return { call, record, again: true };
    }
    const call = await tx.checkinCall.create({
      data: { recordId: record.id, reason: input.reason, sentByEmail: input.byEmail, lastSentAt: now, reached: [] },
    });
    return { call, record, again: false };
  });

  const { call, record } = claimed;
  const reached = await deliver({
    callId: call.id,
    session: record.session,
    childName: record.child.displayName,
    code: record.securityCode,
    reason: input.reason,
    people: await grownUps(record.child.householdId),
  });
  await prisma.checkinCall.update({ where: { id: call.id }, data: { reached: reached as unknown as Prisma.InputJsonValue } });
  await logAudit(
    input.byEmail,
    claimed.again ? "call-parent-again" : "call-parent",
    "checkin",
    record.id,
    `${record.child.displayName}: ${input.reason.toLowerCase()} — ${reached.filter((row) => row.notified || row.text === "sent").length} of ${reached.length} reached`,
  );
  return { id: call.id, again: claimed.again, reached, ...reachedSummary(reached) };
}

/** The desk marks a call sorted. */
export async function clearCall(sessionId: string, callId: string, byEmail: string) {
  const call = await prisma.checkinCall.findUnique({ where: { id: callId }, include: { record: { include: recordInclude } } });
  if (!call || call.record.sessionId !== sessionId) throw new ApiError(404, "not_found", "That call is gone.");
  if (call.clearedAt) return;
  await prisma.checkinCall.update({ where: { id: callId }, data: { clearedAt: new Date(), clearedByEmail: byEmail } });
  await logAudit(byEmail, "clear-parent-call", "checkin", call.recordId, call.record.child.displayName);
}

/** Every call in a room today, newest first per child, for the desk's register. */
export async function callsForSession(sessionId: string) {
  const now = new Date();
  const calls = await prisma.checkinCall.findMany({
    where: { record: { sessionId } },
    include: { record: { select: { childId: true, checkedOutAt: true, session: { select: { closedAt: true } } } } },
    orderBy: { createdAt: "desc" },
  });
  return calls.map((call) => {
    const reached = call.reached as unknown as Reached[];
    return {
      id: call.id,
      childId: call.record.childId,
      reason: call.reason,
      state: callState({ clearedAt: call.clearedAt, checkedOutAt: call.record.checkedOutAt, sessionClosedAt: call.record.session.closedAt }),
      sends: call.sends,
      sentAgo: agoLabel(call.lastSentAt, now),
      canCallAgainIn: (() => {
        const again = callAgain(call.lastSentAt, now);
        return again.ok ? 0 : again.waitSeconds;
      })(),
      answeredBy: call.answeredBy,
      answeredAgo: call.answeredAt ? agoLabel(call.answeredAt, now) : null,
      ...reachedSummary(reached),
    };
  });
}

/**
 * The one call a signed-in person may see, or a 404: they must be an active
 * adult of the child's household now, checked afresh each time, so somebody
 * who has left the household since the call was sent can't open it.
 */
async function callForGrownUp(callId: string, user: User) {
  const call = await prisma.checkinCall.findUnique({ where: { id: callId }, include: { record: { include: recordInclude } } });
  const person = await prisma.person.findUnique({ where: { userId: user.id }, select: { id: true, displayName: true, householdId: true, householdRole: true, active: true, deletedAt: true } });
  const mayOpen =
    call &&
    person &&
    person.active &&
    !person.deletedAt &&
    person.householdRole === "ADULT" &&
    person.householdId !== null &&
    person.householdId === call.record.child.householdId;
  if (!call || !mayOpen) throw new ApiError(404, "not_found", "Not found");
  return { call, person };
}

export async function callForParent(callId: string, user: User) {
  const { call } = await callForGrownUp(callId, user);
  const record = call.record;
  return {
    id: call.id,
    place: placeOf(record.session),
    line: reasonLine(call.reason, firstName(record.child.displayName)),
    code: record.securityCode,
    state: callState({ clearedAt: call.clearedAt, checkedOutAt: record.checkedOutAt, sessionClosedAt: record.session.closedAt }),
    answeredBy: call.answeredBy,
    sentAt: call.lastSentAt.toISOString(),
  };
}

/** "On my way." The first answer stands; a second grown-up answering later is told who already did. */
export async function answerCall(callId: string, user: User) {
  const { call, person } = await callForGrownUp(callId, user);
  const state = callState({ clearedAt: call.clearedAt, checkedOutAt: call.record.checkedOutAt, sessionClosedAt: call.record.session.closedAt });
  if (state !== "open") throw new ApiError(409, "not_open", "It's been sorted — they don't need you now.");
  const { count } = await prisma.checkinCall.updateMany({
    where: { id: call.id, answeredAt: null },
    data: { answeredAt: new Date(), answeredBy: person.displayName },
  });
  if (count === 0) {
    const current = await prisma.checkinCall.findUnique({ where: { id: call.id }, select: { answeredBy: true } });
    return { answeredBy: current?.answeredBy ?? null, already: true };
  }
  await logAudit(user.email, "answer-parent-call", "checkin", call.recordId, call.record.child.displayName);
  return { answeredBy: person.displayName, already: false };
}

/**
 * The screen in church: codes and rooms for every open call in today's open
 * rooms, oldest first. Never a child's name — this is on a wall.
 */
export async function screenCalls() {
  const today = todayIso();
  const calls = await prisma.checkinCall.findMany({
    where: {
      clearedAt: null,
      record: { checkedOutAt: null, session: { closedAt: null } },
    },
    include: { record: { select: { securityCode: true, session: { select: { name: true, room: true, date: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  return calls
    .filter((call) => toIsoDate(call.record.session.date) === today)
    .map((call) => ({ id: call.id, code: call.record.securityCode, place: placeOf(call.record.session), answered: call.answeredBy !== null }));
}
