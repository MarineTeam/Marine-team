import type { RegistrationStatus } from "@prisma/client";

/**
 * Paid events: the rules, with no database and no network in them.
 *
 * A paid place goes through one more state than a free one. Signing up holds
 * it — counted against the capacity, so nobody else can take it while they
 * pay — for long enough to get through a payment page and no longer. Paying
 * turns the hold into a place. Not paying lets it go, and the waiting list
 * moves exactly as it does when somebody cancels.
 *
 * The money side is kept as facts rather than as a status: what the place
 * costs, and what has arrived and gone back. Everything an organiser needs —
 * "paid", "still to pay", "refund due" — is worked out from those two, so a
 * payment that arrives late, twice, or after the event was cancelled is not a
 * special case anybody has to remember. It just shows up as money held for a
 * place that isn't owed, which is what it is.
 */

/** The one currency tickets are sold in. Gift Aid makes this a UK app. */
export const TICKET_CURRENCY = "GBP";

/** The processor won't take a card payment smaller than this. */
export const MIN_PRICE = 30;
/** A typo guard, not a policy: £10,000 a place is somebody's extra zeros. */
export const MAX_PRICE = 1_000_000;

/**
 * How long a place is kept for somebody who has just signed up.
 *
 * Long enough to find a card; short enough that an abandoned payment page
 * doesn't keep the last place from everybody else for an evening. Five minutes
 * over the processor's thirty-minute minimum for a checkout, so the checkout
 * normally closes before the hold does.
 */
export const SIGNUP_HOLD_MINUTES = 35;

/**
 * How long a place is kept for somebody who has come off the waiting list.
 *
 * Much longer, because they didn't choose the moment: the place appeared while
 * they were at work, and they hear about it from a notification or an email.
 */
export const PROMOTED_HOLD_HOURS = 48;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** The processor's limits on how long a checkout may stay open. */
const CHECKOUT_MIN = 31 * MINUTE;
const CHECKOUT_MAX = 23 * HOUR;

/**
 * A ticket amount as people read it. Here rather than borrowed from giving so
 * the sign-up form can use it: lib/giving.ts carries the webhook's crypto,
 * which has no business in a browser bundle.
 */
export function ticketMoney(pence: number): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: TICKET_CURRENCY }).format(pence / 100);
}

export function isPaid(event: { price: number | null }): boolean {
  return event.price !== null && event.price > 0;
}

/** Why a price can't be used, or null when it can. Null itself is "free". */
export function priceProblem(price: number | null): string | null {
  if (price === null) return null;
  if (!Number.isInteger(price)) return "Give the price in pounds and pence.";
  if (price < MIN_PRICE) return "The smallest price a card payment can be is 30p. Leave it blank for a free event.";
  if (price > MAX_PRICE) return "That price looks too high — check for an extra zero.";
  return null;
}

/**
 * A price as an organiser types it: "12", "12.50", "£12.50". Blank is free.
 * Null means it couldn't be read — the caller says so rather than guessing.
 */
export function parsePrice(text: string): { pence: number | null } | null {
  const trimmed = text.trim().replace(/^£/, "").trim();
  if (trimmed === "") return { pence: null };
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(trimmed)) return null;
  const [pounds, pence = ""] = trimmed.split(".");
  const value = Number(pounds) * 100 + Number(pence.padEnd(2, "0"));
  return { pence: value === 0 ? null : value };
}

/** Pence as an organiser would type them back: 1250 → "12.50". */
export function priceText(pence: number | null): string {
  return pence === null ? "" : (pence / 100).toFixed(2);
}

/** Places one sign-up takes: the person plus their guests. */
export function placesFor(guests: number): number {
  return 1 + Math.max(0, guests);
}

/** What a sign-up costs at a price: every place, guests included. */
export function amountFor(price: number, guests: number): number {
  return price * placesFor(guests);
}

type Holdable = { status: RegistrationStatus | string; heldUntil?: Date | null };

/** A hold that is still keeping its place. */
export function holdIsLive(registration: Holdable, now: Date): boolean {
  return (
    registration.status === "HELD" &&
    registration.heldUntil instanceof Date &&
    registration.heldUntil.getTime() > now.getTime()
  );
}

/**
 * Whether a sign-up is using up places right now.
 *
 * A lapsed hold takes none even before anything has got round to marking it
 * lapsed. That is what lets the count be right on a page nobody has written
 * to since: the sweep that tidies up is housekeeping, not what keeps the
 * number honest.
 */
export function takesPlace(registration: Holdable, now: Date): boolean {
  return registration.status === "GOING" || holdIsLive(registration, now);
}

/** When a hold made by signing up lapses. */
export function signupHold(now: Date): Date {
  return new Date(now.getTime() + SIGNUP_HOLD_MINUTES * MINUTE);
}

/**
 * When a hold made by the waiting list moving lapses.
 *
 * Never past the start of the event — a place held until after it happened
 * is a place nobody else could have had — but never less than a signup's
 * hold either, so a place that turns up an hour before still gives somebody a
 * fair chance at it.
 */
export function promotedHold(now: Date, startsAt: Date): Date {
  const full = now.getTime() + PROMOTED_HOLD_HOURS * HOUR;
  const floor = now.getTime() + SIGNUP_HOLD_MINUTES * MINUTE;
  return new Date(Math.max(floor, Math.min(full, startsAt.getTime())));
}

/**
 * When a checkout opened now should close.
 *
 * With the hold, where the processor allows it. The processor insists on at
 * least thirty minutes and at most a day, so a checkout opened near the end of
 * a hold can outlast it by a few minutes — and a payment in those minutes is
 * handled like any other late one (see `afterPayment`) — and one opened at the
 * start of a two-day hold closes after a day and can simply be opened again.
 */
export function checkoutExpiry(now: Date, heldUntil: Date): Date {
  const at = heldUntil.getTime();
  return new Date(
    Math.min(now.getTime() + CHECKOUT_MAX, Math.max(now.getTime() + CHECKOUT_MIN, at)),
  );
}

export type Position = {
  /** Money received and not refunded. */
  paid: number;
  /** Money that has gone back. */
  refunded: number;
  /** What the place they have, or are holding, costs. */
  owes: number;
  /** Still to pay before a held place is theirs. */
  outstanding: number;
  /** Money held that no place accounts for. */
  refundDue: number;
};

/**
 * Where a sign-up stands with its money.
 *
 * A cancelled or waiting sign-up owes nothing, so whatever it paid is due
 * back. That one rule covers the cases worth worrying about: somebody who paid
 * and then dropped out, somebody who paid twice in two tabs, and somebody
 * whose payment arrived after their hold had lapsed and the place had gone.
 * Whether to refund is still the organiser's call — the app says what is due,
 * and the button is theirs to press.
 */
export function positionOf(
  registration: { status: RegistrationStatus | string; amountDue: number | null },
  payments: readonly { amount: number; refunded: number }[],
): Position {
  const refunded = payments.reduce((total, payment) => total + Math.min(payment.refunded, payment.amount), 0);
  const paid = payments.reduce((total, payment) => total + Math.max(0, payment.amount - payment.refunded), 0);
  const holding = registration.status === "GOING" || registration.status === "HELD";
  const owes = holding ? (registration.amountDue ?? 0) : 0;
  return {
    paid,
    refunded,
    owes,
    outstanding: registration.status === "HELD" ? Math.max(0, owes - paid) : 0,
    refundDue: Math.max(0, paid - owes),
  };
}

/**
 * What a payment does to the sign-up it was for.
 *
 * `left` is the places free *not counting this sign-up*, under the event's
 * lock; null is unlimited. Returns the status to move to, or null to leave it.
 *
 *  - A live hold, paid in full, becomes a place. Its places were already set
 *    aside, so there is nothing to check.
 *  - A hold that lapsed before the money arrived — the payment page outlasted
 *    it, or the processor was slow to say — still becomes a place if one is
 *    free. They paid for it; refusing a free place to make a point would be
 *    perverse. If none is free, the hold is let go and the money shows as due
 *    back.
 *  - A sign-up already cancelled gets its place back on the same terms.
 *  - Nothing becomes a place after the event is over, or on less than the
 *    full amount.
 */
export function afterPayment(
  registration: {
    status: RegistrationStatus | string;
    amountDue: number | null;
    guests: number;
    heldUntil: Date | null;
  },
  paid: number,
  left: number | null,
  context: { now: Date; over: boolean },
): "GOING" | "CANCELLED" | null {
  if (registration.status === "GOING") return null;
  if (registration.amountDue === null || paid < registration.amountDue) return null;

  const fits = left === null || left >= placesFor(registration.guests);
  if (registration.status === "HELD") {
    if (context.over) return "CANCELLED";
    if (holdIsLive(registration, context.now)) return "GOING";
    return fits ? "GOING" : "CANCELLED";
  }
  if (context.over) return null;
  return registration.status === "CANCELLED" && fits ? "GOING" : null;
}

// ------------------------------------------------------------ processor --

/**
 * The form a hosted checkout is opened with.
 *
 * Form-encoded with bracketed keys because that is what the processor's API
 * takes; built here so a test can read exactly what is sent. It carries the
 * sign-up's id in two places — on the checkout, which the completion event
 * reports, and on the payment, which a refund made from the processor's own
 * dashboard reports — and nothing about the person but the email they gave,
 * to save them typing it again.
 */
export function checkoutForm(input: {
  registrationId: string;
  eventId: string;
  title: string;
  amountDue: number;
  guests: number;
  email: string;
  payUrl: string;
  expiresAt: Date;
}): URLSearchParams {
  const places = placesFor(input.guests);
  const even = input.amountDue % places === 0;
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("success_url", `${input.payUrl}?paid=1`);
  form.set("cancel_url", input.payUrl);
  form.set("client_reference_id", input.registrationId);
  form.set("customer_email", input.email);
  form.set("expires_at", String(Math.floor(input.expiresAt.getTime() / 1000)));
  form.set("line_items[0][quantity]", String(even ? places : 1));
  form.set("line_items[0][price_data][currency]", TICKET_CURRENCY.toLowerCase());
  form.set("line_items[0][price_data][unit_amount]", String(even ? input.amountDue / places : input.amountDue));
  form.set(
    "line_items[0][price_data][product_data][name]",
    even ? input.title.slice(0, 200) : `${input.title.slice(0, 180)} (${places} places)`,
  );
  form.set("metadata[kind]", "ticket");
  form.set("metadata[registration]", input.registrationId);
  form.set("metadata[event]", input.eventId);
  form.set("payment_intent_data[metadata][kind]", "ticket");
  form.set("payment_intent_data[metadata][registration]", input.registrationId);
  return form;
}

/** Whether a checkout was opened for a ticket rather than a gift. */
export function isTicketSession(session: unknown): boolean {
  if (typeof session !== "object" || session === null) return false;
  const metadata = (session as { metadata?: { kind?: unknown } }).metadata;
  return metadata?.kind === "ticket";
}

/** A completed ticket payment, reduced to what is kept. */
export type TicketCheckout = {
  externalId: string;
  registrationId: string;
  eventId: string | null;
  amount: number;
  currency: string;
  paymentRef: string | null;
  paidAt: Date;
};

function sessionOf(event: unknown, types: readonly string[]): Record<string, unknown> | null {
  if (typeof event !== "object" || event === null) return null;
  const outer = event as { type?: unknown; data?: { object?: unknown } };
  if (typeof outer.type !== "string" || !types.includes(outer.type)) return null;
  const object = outer.data?.object;
  return typeof object === "object" && object !== null ? (object as Record<string, unknown>) : null;
}

/**
 * A ticket checkout the money has actually arrived for.
 *
 * "Completed" is not "paid": with a bank-debit method the checkout completes
 * and the money follows days later, in a second event. Only `paid` counts, so
 * a place is never confirmed on a promise.
 */
export function readTicketCheckout(event: unknown): TicketCheckout | null {
  const session = sessionOf(event, [
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
  ]);
  if (!session || !isTicketSession(session)) return null;
  if (session.payment_status !== "paid") return null;

  const metadata = session.metadata as { registration?: unknown; event?: unknown };
  const amount = session.amount_total;
  if (typeof session.id !== "string" || typeof metadata.registration !== "string") return null;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0) return null;

  const created = (event as { created?: unknown }).created;
  return {
    externalId: session.id,
    registrationId: metadata.registration,
    eventId: typeof metadata.event === "string" ? metadata.event : null,
    amount,
    currency: typeof session.currency === "string" ? session.currency.toUpperCase() : TICKET_CURRENCY,
    paymentRef: typeof session.payment_intent === "string" ? session.payment_intent : null,
    paidAt: typeof created === "number" ? new Date(created * 1000) : new Date(),
  };
}

/** A ticket checkout that closed unpaid: the sign-up and which checkout it was. */
export function readTicketExpiry(event: unknown): { registrationId: string; checkoutId: string } | null {
  const session = sessionOf(event, ["checkout.session.expired"]);
  if (!session || !isTicketSession(session)) return null;
  const registration = (session.metadata as { registration?: unknown }).registration;
  if (typeof session.id !== "string" || typeof registration !== "string") return null;
  return { registrationId: registration, checkoutId: session.id };
}

/**
 * A refund, as the processor reports it: the references it might be filed
 * under, and the running total refunded so far.
 *
 * Both references, because a gift recorded before payment references were
 * kept can only be found by the charge, and everything since by the payment.
 */
export function readChargeRefund(
  event: unknown,
): { references: string[]; refunded: number | null } | null {
  const charge = sessionOf(event, ["charge.refunded"]);
  if (!charge) return null;
  const references = [charge.payment_intent, charge.id].filter(
    (reference): reference is string => typeof reference === "string",
  );
  if (references.length === 0) return null;
  const refunded = charge.amount_refunded;
  return {
    references,
    refunded: typeof refunded === "number" && Number.isInteger(refunded) && refunded >= 0 ? refunded : null,
  };
}
