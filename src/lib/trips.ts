import type { ClearanceKind, TripPlaceStatus } from "@prisma/client";
import { kindLabel, type ClearanceState } from "@/lib/clearance";
import type { OtherReceiptIn } from "@/lib/accounts";
import { addIsoDays, compareIsoDates, fromIsoDate, toIsoDate, type IsoDate } from "@/lib/dates";

/**
 * The rules for youth trips and weekends away: who may go, what is owed and
 * when, how many leaders it takes, and when the children's details go.
 *
 * Pure, so they can be tested without a database; lib/trips-query.ts does the
 * reading and writing.
 */

/** The line trip money is shown on in Receipts and payments. */
export const TRIP_LINE = "Youth trips";

/** The most payments a plan can be split into. */
export const MAX_INSTALMENTS = 12;

/** The smallest amount a card payment can be, as for tickets. */
export const MIN_ONLINE = 30;

/** Up to two people to ring in an emergency. */
export const MAX_CONTACTS = 2;

export const STATUS_LABELS: Record<TripPlaceStatus, string> = {
  PLACE: "Has a place",
  WAITING: "Waiting list",
  WITHDRAWN: "Withdrawn",
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function parts(iso: IsoDate) {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
}

/** "3 July 2027" — the way a letter home writes a date. */
export function longDate(iso: IsoDate): string {
  const { year, month, day } = parts(iso);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** "3–5 July 2027", "30 June – 2 July 2027", or one day on its own. */
export function dateSpan(startsOn: IsoDate, endsOn: IsoDate): string {
  if (startsOn === endsOn) return longDate(startsOn);
  const a = parts(startsOn);
  const b = parts(endsOn);
  if (a.year !== b.year) return `${longDate(startsOn)} – ${longDate(endsOn)}`;
  if (a.month !== b.month) return `${a.day} ${MONTHS[a.month - 1]} – ${longDate(endsOn)}`;
  return `${a.day}–${longDate(endsOn)}`;
}

/** How many nights away: 0 for a day trip. */
export function nights(startsOn: IsoDate, endsOn: IsoDate): number {
  return Math.round((fromIsoDate(endsOn).getTime() - fromIsoDate(startsOn).getTime()) / 86_400_000);
}

/** Someone's age in whole years on a day. A birthday on the day counts. */
export function ageOn(dateOfBirth: IsoDate, on: IsoDate): number {
  const born = parts(dateOfBirth);
  const day = parts(on);
  let age = day.year - born.year;
  if (day.month < born.month || (day.month === born.month && day.day < born.day)) age -= 1;
  return age;
}

/** The ages a trip is for, as a sentence fragment, or null for any age. */
export function agesLabel(trip: { minAge: number | null; maxAge: number | null }): string | null {
  const { minAge, maxAge } = trip;
  if (minAge !== null && maxAge !== null) return minAge === maxAge ? `age ${minAge}` : `ages ${minAge} to ${maxAge}`;
  if (minAge !== null) return `${minAge} and over`;
  if (maxAge !== null) return `up to ${maxAge}`;
  return null;
}

/**
 * Why a child can't go because of their age, or null if they can.
 *
 * Ages are taken on the first day of the trip, which is what a venue's rules
 * mean, not on the day somebody signs up months before.
 */
export function ageProblem(
  dateOfBirth: IsoDate | null,
  trip: { minAge: number | null; maxAge: number | null; startsOn: IsoDate },
): string | null {
  if (trip.minAge === null && trip.maxAge === null) return null;
  if (!dateOfBirth) return "Give the child's date of birth: this trip has an age range.";
  const age = ageOn(dateOfBirth, trip.startsOn);
  if (age < 0) return "That date of birth is after the trip.";
  const range = agesLabel(trip) as string;
  const tooYoung = trip.minAge !== null && age < trip.minAge;
  const tooOld = trip.maxAge !== null && age > trip.maxAge;
  if (!tooYoung && !tooOld) return null;
  return `This trip is for ${range}. On ${longDate(trip.startsOn)} they'll be ${age}.`;
}

/** The last day to sign up. */
export function closesOn(trip: { closesOn: IsoDate | null; startsOn: IsoDate }): IsoDate {
  return trip.closesOn ?? addIsoDays(trip.startsOn, -1);
}

/** Whether sign-up is open on a day. */
export function isOpen(trip: { closesOn: IsoDate | null; startsOn: IsoDate }, today: IsoDate): boolean {
  return compareIsoDates(today, closesOn(trip)) <= 0;
}

export type Instalment = { dueOn: IsoDate; amount: number };

/**
 * What is wrong with a payment plan, or null.
 *
 * The amounts add up to the price exactly — a plan that comes to a pound
 * less than the price is a pound nobody asks for — and the last one falls by
 * the first day. A free trip has no plan; a paid one with no plan is due in
 * full on booking.
 */
export function scheduleProblem(instalments: readonly Instalment[], price: number, startsOn: IsoDate): string | null {
  if (price === 0) return instalments.length > 0 ? "A free trip has no payments." : null;
  if (instalments.length === 0) return null;
  if (instalments.length > MAX_INSTALMENTS) return `Split it into ${MAX_INSTALMENTS} payments at most.`;
  if (instalments.some((row) => !Number.isInteger(row.amount) || row.amount <= 0)) return "Each payment needs an amount.";
  const days = new Set(instalments.map((row) => row.dueOn));
  if (days.size !== instalments.length) return "Two payments fall on the same day.";
  if (instalments.some((row) => compareIsoDates(row.dueOn, startsOn) > 0)) return "Every payment falls by the first day of the trip.";
  const total = instalments.reduce((sum, row) => sum + row.amount, 0);
  if (total !== price) return `The payments come to ${pounds(total)}, not the price of ${pounds(price)}.`;
  return null;
}

function pounds(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

/**
 * One child's plan: the trip's, scaled to what this child pays.
 *
 * A funded place at half price pays half of each instalment, rounded down,
 * with the last taking the pennies — so the plan still adds up to exactly
 * what they owe. With no plan, the whole amount is due on the day they booked.
 */
export function scheduleFor(
  instalments: readonly Instalment[],
  price: number,
  amountDue: number,
  bookedOn: IsoDate,
): Instalment[] {
  if (amountDue <= 0) return [];
  const sorted = [...instalments].sort((a, b) => compareIsoDates(a.dueOn, b.dueOn));
  if (sorted.length === 0 || price <= 0) return [{ dueOn: bookedOn, amount: amountDue }];
  if (amountDue === price) return sorted;
  let given = 0;
  return sorted.map((row, index) => {
    const amount = index === sorted.length - 1 ? amountDue - given : Math.floor((row.amount * amountDue) / price);
    given += amount;
    return { dueOn: row.dueOn, amount };
  });
}

export type Standing = {
  total: number;
  paid: number;
  /** Still to pay, in all. Negative when more came in than was owed. */
  owed: number;
  /** Owed by today and not yet paid. */
  dueNow: number;
  /** The next payment still to come, after anything due now. */
  next: Instalment | null;
  behind: boolean;
  paidUp: boolean;
};

/**
 * Where a child's payments stand on a day.
 *
 * Money is applied to the earliest instalments first, so paying ahead clears
 * the next payment rather than sitting as credit against the last one.
 */
export function standing(schedule: readonly Instalment[], paid: number, today: IsoDate): Standing {
  const total = schedule.reduce((sum, row) => sum + row.amount, 0);
  let dueByToday = 0;
  for (const row of schedule) if (compareIsoDates(row.dueOn, today) <= 0) dueByToday += row.amount;
  const dueNow = Math.max(0, dueByToday - paid);
  const covered = Math.max(paid, dueByToday);
  let cumulative = 0;
  let next: Instalment | null = null;
  for (const row of schedule) {
    cumulative += row.amount;
    if (compareIsoDates(row.dueOn, today) > 0 && cumulative > covered) {
      next = { dueOn: row.dueOn, amount: cumulative - covered };
      break;
    }
  }
  return { total, paid, owed: total - paid, dueNow, next, behind: dueNow > 0, paidUp: paid >= total };
}

/** Why an amount can't be paid online, or null. */
export function payProblem(amount: number, owed: number): string | null {
  if (!Number.isInteger(amount) || amount <= 0) return "Say how much to pay.";
  if (owed <= 0) return "There's nothing left to pay.";
  if (amount > owed) return `That's more than the ${pounds(owed)} still to pay.`;
  if (amount < MIN_ONLINE) return "That's too small to pay by card. Pay it with the next one.";
  return null;
}

/**
 * How many cleared adults a number of children needs: one per `ratio`
 * children, and never fewer than two — one adult alone with children is the
 * arrangement every safeguarding policy rules out, whatever the numbers.
 */
export function leadersNeeded(children: number, ratio: number): number {
  if (children <= 0) return 0;
  return Math.max(2, Math.ceil(children / Math.max(1, ratio)));
}

/**
 * The day a leader's clearances are judged on: the trip's last day, or today
 * once it is over. A check that runs out halfway through the week doesn't
 * cover the week.
 */
export function clearanceDay(trip: { endsOn: IsoDate }, today: IsoDate): IsoDate {
  return compareIsoDates(today, trip.endsOn) > 0 ? today : trip.endsOn;
}

/**
 * Why a leader isn't counted, in words that fit a trip: "a criminal-records
 * check won't be current on the last day".
 */
export function leaderReason(failing: readonly { kind: ClearanceKind; state: ClearanceState }[], over: boolean): string {
  const phrases = failing.map(({ kind, state }) => {
    const what = kindLabel(kind);
    if (state === "missing") return `no record of ${what}`;
    if (state === "withdrawn") return `withdrawn: ${what}`;
    return over ? `${what} has run out` : `${what} won't be current on the last day`;
  });
  const text = phrases.join("; ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** The day the children's details go. */
export function wipeDay(trip: { endsOn: IsoDate; wipeAfterDays: number }): IsoDate {
  return addIsoDays(trip.endsOn, Math.max(1, trip.wipeAfterDays));
}

/** Whether the children's details are due to go. */
export function wipeDue(trip: { endsOn: IsoDate; wipeAfterDays: number }, today: IsoDate): boolean {
  return compareIsoDates(today, wipeDay(trip)) >= 0;
}

export type Contact = { name: string; relation: string; phone: string };

/** The emergency contacts kept as JSON, read back safely. */
export function contactsFrom(value: unknown): Contact[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
    .map((row) => ({
      name: typeof row.name === "string" ? row.name : "",
      relation: typeof row.relation === "string" ? row.relation : "",
      phone: typeof row.phone === "string" ? row.phone : "",
    }))
    .filter((row) => row.name && row.phone)
    .slice(0, MAX_CONTACTS);
}

/** Who is missing from a headcount: those with a place who weren't ticked. */
export function missingFrom<T extends { id: string }>(placed: readonly T[], present: readonly string[]): T[] {
  const seen = new Set(present);
  return placed.filter((child) => !seen.has(child.id));
}

export type TripFields = {
  startsOn: IsoDate;
  endsOn: IsoDate;
  minAge: number | null;
  maxAge: number | null;
  closesOn: IsoDate | null;
  published: boolean;
  consentText: string;
  price: number;
  instalments: readonly Instalment[];
};

/** What is wrong with a trip as set up, or null. */
export function tripProblem(trip: TripFields): string | null {
  if (compareIsoDates(trip.endsOn, trip.startsOn) < 0) return "It can't end before it starts.";
  if (trip.minAge !== null && trip.maxAge !== null && trip.minAge > trip.maxAge) return "The youngest age is above the oldest.";
  if (trip.closesOn && compareIsoDates(trip.closesOn, trip.startsOn) >= 0) return "Sign-up has to close before the first day.";
  if (trip.published && !trip.consentText.trim()) return "Write what parents agree to before it goes up.";
  return scheduleProblem(trip.instalments, trip.price, trip.startsOn);
}

/**
 * Trip money for Receipts and payments: each payment on the day it came, in
 * the trip's fund, and each refund taken off on the day it went back — so a
 * refund next year doesn't rewrite this year's accounts.
 */
export function tripReceipts(
  payments: readonly {
    amount: number;
    refunded: number;
    paidOn: Date;
    refundedOn: Date | null;
    trip: { fundId: string | null } | null;
  }[],
): OtherReceiptIn[] {
  const receipts: OtherReceiptIn[] = [];
  for (const payment of payments) {
    const fundId = payment.trip?.fundId ?? null;
    receipts.push({ fundId, amount: payment.amount, receivedOn: toIsoDate(payment.paidOn), line: TRIP_LINE });
    if (payment.refunded > 0) {
      const on = toIsoDate(payment.refundedOn ?? payment.paidOn);
      receipts.push({ fundId, amount: -payment.refunded, receivedOn: on, line: TRIP_LINE });
    }
  }
  return receipts;
}

/** Whether a checkout was opened for a trip. */
export function isTripSession(session: unknown): boolean {
  if (typeof session !== "object" || session === null) return false;
  const metadata = (session as { metadata?: { kind?: unknown } }).metadata;
  return metadata?.kind === "trip";
}

/** The form that opens a checkout for a payment towards a trip. */
export function tripCheckoutForm(input: {
  signupId: string;
  tripId: string;
  title: string;
  childName: string;
  amount: number;
  email: string;
  returnUrl: string;
}): URLSearchParams {
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("success_url", `${input.returnUrl}?paid=1`);
  form.set("cancel_url", input.returnUrl);
  form.set("client_reference_id", input.signupId);
  form.set("customer_email", input.email);
  form.set("line_items[0][quantity]", "1");
  form.set("line_items[0][price_data][currency]", "gbp");
  form.set("line_items[0][price_data][unit_amount]", String(input.amount));
  form.set("line_items[0][price_data][product_data][name]", `${input.title.slice(0, 150)} — ${input.childName.slice(0, 40)}`);
  form.set("metadata[kind]", "trip");
  form.set("metadata[signup]", input.signupId);
  form.set("metadata[trip]", input.tripId);
  form.set("payment_intent_data[metadata][kind]", "trip");
  form.set("payment_intent_data[metadata][signup]", input.signupId);
  return form;
}

export type TripCheckout = {
  externalId: string;
  signupId: string;
  tripId: string | null;
  amount: number;
  paymentRef: string | null;
  paidAt: Date;
};

/** A completed trip payment from the processor's webhook, or null. */
export function readTripCheckout(event: unknown): TripCheckout | null {
  if (typeof event !== "object" || event === null) return null;
  const outer = event as { type?: unknown; created?: unknown; data?: { object?: unknown } };
  if (outer.type !== "checkout.session.completed" && outer.type !== "checkout.session.async_payment_succeeded") return null;
  const session = outer.data?.object as Record<string, unknown> | undefined;
  if (!session || !isTripSession(session) || session.payment_status !== "paid") return null;
  const metadata = session.metadata as { signup?: unknown; trip?: unknown };
  const amount = session.amount_total;
  if (typeof session.id !== "string" || typeof metadata.signup !== "string") return null;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0) return null;
  return {
    externalId: session.id,
    signupId: metadata.signup,
    tripId: typeof metadata.trip === "string" ? metadata.trip : null,
    amount,
    paymentRef: typeof session.payment_intent === "string" ? session.payment_intent : null,
    paidAt: typeof outer.created === "number" ? new Date(outer.created * 1000) : new Date(),
  };
}
