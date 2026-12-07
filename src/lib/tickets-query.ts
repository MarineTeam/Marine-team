import { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { prisma } from "@/lib/db";
import { lockEvent, placesLeft, promoteWaitlist, seatsTaken, type Promotion } from "@/lib/events";
import { closeCheckout, openCheckout, paymentsConfigured, refundPayment } from "@/lib/payments-api";
import { isPluginEnabled } from "@/lib/plugins";
import { siteUrl } from "@/lib/seo";
import {
  afterPayment,
  checkoutExpiry,
  checkoutForm,
  holdIsLive,
  positionOf,
  type Position,
  type TicketCheckout,
} from "@/lib/tickets";

/**
 * Paid events against the database and the processor. The rules are in
 * lib/tickets.ts; the seat-counting and the lock are lib/events.ts's, used
 * exactly as a free sign-up uses them.
 */

/**
 * Whether a paid event can take bookings: the switch is on, and there is a key
 * to open checkouts with and a secret to hear back with. Without the second,
 * money would arrive and no place would ever be confirmed.
 */
export async function paidEventsReady(): Promise<boolean> {
  return paymentsConfigured() && (await isPluginEnabled("paid-events"));
}

/** The page somebody pays on, or sees that they have. */
export function payPath(token: string): string {
  return `/events/pay/${token}`;
}

/**
 * Opens a checkout for a held place and returns where to send them.
 *
 * Closes whatever checkout was open for it first: two open checkouts are two
 * ways to pay for one place. That close is best effort, and a payment that
 * slips through it shows on the organiser's list as due back.
 */
export async function startCheckout(registrationId: string, now: Date = new Date()): Promise<string> {
  const registration = await prisma.eventRegistration.findUnique({
    where: { id: registrationId },
    include: { event: { select: { id: true, title: true } } },
  });
  if (!registration) throw new ApiError(404, "not_found", "That booking no longer exists.");
  if (!holdIsLive(registration, now) || !registration.amountDue || !registration.payToken) {
    throw new ApiError(409, "not_held", "This place isn't being held any more.");
  }

  if (registration.checkoutId) await closeCheckout(registration.checkoutId);
  const checkout = await openCheckout(
    checkoutForm({
      registrationId: registration.id,
      eventId: registration.event.id,
      title: registration.event.title,
      amountDue: registration.amountDue,
      guests: registration.guests,
      email: registration.email,
      payUrl: siteUrl(payPath(registration.payToken)),
      expiresAt: checkoutExpiry(now, registration.heldUntil as Date),
    }),
  );
  await prisma.eventRegistration.update({
    where: { id: registration.id },
    data: { checkoutId: checkout.id },
  });
  return checkout.url;
}

export type PaymentOutcome = {
  recorded: boolean;
  /** The sign-up this payment turned into a place, to tell them. */
  confirmed: Promotion | null;
  /** Whoever a released hold's places went to. */
  promoted: Promotion[];
};

/**
 * Records a ticket payment, exactly once, and decides what it means for the
 * place it was for (see `afterPayment`).
 *
 * The money is recorded whatever happens to the place — even for a sign-up
 * or an event that has since been deleted. It arrived, so the accounts say so.
 */
export async function recordTicketPayment(
  incoming: TicketCheckout,
  now: Date = new Date(),
): Promise<PaymentOutcome> {
  const nothing: PaymentOutcome = { recorded: false, confirmed: null, promoted: [] };
  const seen = await prisma.ticketPayment.findUnique({
    where: { externalId: incoming.externalId },
    select: { id: true },
  });
  if (seen) return nothing;

  const registration = await prisma.eventRegistration.findUnique({
    where: { id: incoming.registrationId },
    select: { id: true, eventId: true, name: true },
  });
  const eventId = registration?.eventId ?? incoming.eventId;
  const event = eventId
    ? await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, title: true } })
    : null;

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.ticketPayment.create({
        data: {
          registrationId: registration?.id ?? null,
          eventId: event?.id ?? null,
          eventTitle: event?.title ?? "An event that has since been deleted",
          name: registration?.name ?? "",
          amount: incoming.amount,
          currency: incoming.currency,
          externalId: incoming.externalId,
          paymentRef: incoming.paymentRef,
          paidAt: incoming.paidAt,
        },
      });
      if (!registration || !event) return { recorded: true, confirmed: null, promoted: [] };

      const locked = await lockEvent(tx, event.id);
      const current = await tx.eventRegistration.findUnique({
        where: { id: registration.id },
        include: { payments: { select: { amount: true, refunded: true } } },
      });
      if (!current) return { recorded: true, confirmed: null, promoted: [] };

      const others = await tx.eventRegistration.findMany({
        where: { eventId: locked.id, status: { in: ["GOING", "HELD"] }, id: { not: current.id } },
        select: { guests: true, status: true, heldUntil: true },
      });
      const left = placesLeft(locked, seatsTaken(others, now));
      const over = (locked.endsAt ?? locked.startsAt).getTime() <= now.getTime();
      const paid = positionOf(current, current.payments).paid;
      const next = afterPayment(current, paid, left, { now, over });

      if (next === "GOING") {
        const updated = await tx.eventRegistration.update({
          where: { id: current.id },
          data: { status: "GOING", paidAt: incoming.paidAt, heldUntil: null, cancelledAt: null, checkoutId: null },
        });
        return { recorded: true, confirmed: { registration: updated, event: locked }, promoted: [] };
      }
      if (next === "CANCELLED") {
        await tx.eventRegistration.update({
          where: { id: current.id },
          data: { status: "CANCELLED", cancelledAt: now },
        });
        const promoted = await promoteWaitlist(tx, locked, now);
        return {
          recorded: true,
          confirmed: null,
          promoted: promoted.map((row) => ({ registration: row, event: locked })),
        };
      }
      return { recorded: true, confirmed: null, promoted: [] };
    });
  } catch (error) {
    // The same delivery twice at once: the unique index decides, and the
    // loser reports that it was already recorded rather than failing.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return nothing;
    throw error;
  }
}

/**
 * Lets lapsed holds on one event go, and moves the waiting list into the
 * places they free.
 */
export async function sweepEvent(eventId: string, now: Date = new Date()): Promise<Promotion[]> {
  return prisma.$transaction(async (tx) => {
    const event = await lockEvent(tx, eventId);
    const promoted = await promoteWaitlist(tx, event, now);
    return promoted.map((registration) => ({ registration, event }));
  });
}

/**
 * A checkout closed unpaid. Forgets it, if it was the open one, and lets the
 * hold go if that has lapsed too — the checkout normally closes with it.
 */
export async function checkoutClosed(
  registrationId: string,
  checkoutId: string,
  now: Date = new Date(),
): Promise<Promotion[]> {
  const registration = await prisma.eventRegistration.findUnique({
    where: { id: registrationId },
    select: { eventId: true },
  });
  if (!registration) return [];
  await prisma.eventRegistration.updateMany({
    where: { id: registrationId, checkoutId },
    data: { checkoutId: null },
  });
  return sweepEvent(registration.eventId, now);
}

/**
 * The nightly backstop: every event with a lapsed hold, swept. Holds are
 * normally let go sooner — by the checkout closing, by the next sign-up, by
 * anybody opening the event — and this catches the ones nothing touched.
 */
export async function sweepAllHolds(now: Date = new Date()): Promise<Promotion[]> {
  const events = await prisma.eventRegistration.findMany({
    where: { status: "HELD", heldUntil: { lte: now } },
    select: { eventId: true },
    distinct: ["eventId"],
  });
  const promoted: Promotion[] = [];
  for (const { eventId } of events) promoted.push(...(await sweepEvent(eventId, now)));
  return promoted;
}

/**
 * Whether an event has lapsed holds waiting to be let go — a cheap check, so
 * a page can sweep only when there is something to sweep.
 */
export async function hasLapsedHolds(eventId: string, now: Date = new Date()): Promise<boolean> {
  const count = await prisma.eventRegistration.count({
    where: { eventId, status: "HELD", heldUntil: { lte: now } },
  });
  return count > 0;
}

/**
 * A refund the processor reports, made from here or from its own dashboard.
 * It reports the running total refunded, so this sets rather than adds.
 */
export async function markTicketRefunded(
  references: readonly string[],
  refunded: number | null,
): Promise<boolean> {
  const payment = await prisma.ticketPayment.findFirst({
    where: { paymentRef: { in: [...references] } },
    select: { id: true, amount: true },
  });
  if (!payment) return false;
  await prisma.ticketPayment.update({
    where: { id: payment.id },
    data: { refunded: Math.min(payment.amount, refunded ?? payment.amount), refundedAt: new Date() },
  });
  return true;
}

/**
 * An organiser refunding whatever is due back on a sign-up.
 *
 * Only what is due — see `positionOf` — so a place somebody still has can't
 * be refunded by mistake: taking them off the list comes first, and is its
 * own decision. The newest payment is refunded first, which is the duplicate
 * when there are two.
 *
 * Each refund carries an idempotency key made from the payment and how much of
 * it had gone back, so pressing the button again after a timeout repeats the
 * same refund rather than making a second one.
 */
export async function refundRegistration(registrationId: string): Promise<number> {
  const registration = await prisma.eventRegistration.findUnique({
    where: { id: registrationId },
    include: { payments: { orderBy: { paidAt: "desc" } } },
  });
  if (!registration) throw new ApiError(404, "not_found", "That sign-up no longer exists.");

  const due = positionOf(registration, registration.payments).refundDue;
  if (due <= 0) throw new ApiError(409, "nothing_due", "Nothing is due back on this sign-up.");

  let remaining = due;
  for (const payment of registration.payments) {
    if (remaining <= 0) break;
    const available = payment.amount - payment.refunded;
    if (available <= 0 || !payment.paymentRef) continue;
    const amount = Math.min(available, remaining);
    await refundPayment(payment.paymentRef, amount, `ticket-refund-${payment.id}-${payment.refunded}`);
    await prisma.ticketPayment.update({
      where: { id: payment.id },
      data: { refunded: payment.refunded + amount, refundedAt: new Date() },
    });
    remaining -= amount;
  }
  if (remaining === due) {
    throw new ApiError(
      409,
      "no_reference",
      "This payment can only be refunded from the payment processor's own dashboard.",
    );
  }
  return due - remaining;
}

/** Each sign-up's money on one event, for the organiser's list. */
export async function positionsFor(eventId: string): Promise<Map<string, Position>> {
  const registrations = await prisma.eventRegistration.findMany({
    where: { eventId },
    select: {
      id: true,
      status: true,
      amountDue: true,
      payments: { select: { amount: true, refunded: true } },
    },
  });
  return new Map(registrations.map((row) => [row.id, positionOf(row, row.payments)]));
}

/** Money taken for an event and not refunded — what deleting it would orphan. */
export async function moneyHeldFor(eventId: string): Promise<number> {
  const payments = await prisma.ticketPayment.findMany({
    where: { eventId },
    select: { amount: true, refunded: true },
  });
  return payments.reduce((total, payment) => total + Math.max(0, payment.amount - payment.refunded), 0);
}

/** What the pay page shows. */
export async function payPageFor(token: string) {
  const registration = await prisma.eventRegistration.findUnique({
    where: { payToken: token },
    include: {
      event: true,
      payments: { select: { amount: true, refunded: true } },
    },
  });
  if (!registration) return null;
  return { registration, position: positionOf(registration, registration.payments) };
}
