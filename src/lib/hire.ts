import type { DepositState, HireStatus } from "@prisma/client";
import type { OtherReceiptIn } from "@/lib/accounts";
import { addIsoDays, compareIsoDates, isIsoDate, toIsoDate, type IsoDate } from "@/lib/dates";
import { zonedInstant } from "@/lib/recurrence";

/**
 * Hiring rooms out to outside groups: the rules. The database side is
 * lib/hire-query.ts.
 *
 * Money is pence throughout, as everywhere in the app. A hire's price is the
 * hourly rate times its minutes, rounded to the penny once, at the end.
 */

export type { DepositState, HireStatus };

/** The line paid hire lands on in Receipts and payments. */
export const HIRE_LINE = "Hall hire";

export const STATUS_LABELS: Record<HireStatus, string> = {
  ENQUIRY: "Enquiry",
  CONFIRMED: "Confirmed",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
};

export const DEPOSIT_LABELS: Record<DepositState, string> = {
  NONE: "Not taken",
  HELD: "Held",
  RETURNED: "Returned",
  KEPT: "Kept",
};

/** How long after a hirer's last booking a key still with them is worth a nudge. */
export const KEY_GRACE_DAYS = 14;
export const MAX_WEEKS = 52;
export const MAX_SESSION_MINUTES = 12 * 60;

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type SessionAsk = { date: string; start: string; end: string; weeks: number };
export type Span = { startsAt: Date; endsAt: Date };

/** What's wrong with a requested time, or null. `today` is the church's today. */
export function sessionProblem(ask: SessionAsk, today: IsoDate): string | null {
  if (!isIsoDate(ask.date)) return "Choose a date.";
  if (!CLOCK.test(ask.start) || !CLOCK.test(ask.end)) return "Give a start and a finish time.";
  if (compareIsoDates(ask.date, today) < 0) return "That date has gone.";
  const minutes = clockMinutes(ask.end) - clockMinutes(ask.start);
  if (minutes <= 0) return "The finish has to be after the start, on the same day.";
  if (minutes > MAX_SESSION_MINUTES) return "A booking can be at most twelve hours.";
  if (!Number.isInteger(ask.weeks) || ask.weeks < 1 || ask.weeks > MAX_WEEKS) return `Weekly for between 1 and ${MAX_WEEKS} weeks.`;
  return null;
}

function clockMinutes(clock: string): number {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * The sessions a request makes: the same wall-clock time each week in the
 * given zone, so a Tuesday 7pm group stays at 7pm after the clocks change.
 */
export function buildSessions(ask: SessionAsk, timeZone: string): Span[] {
  return Array.from({ length: ask.weeks }, (_, week) => {
    const date = addIsoDays(ask.date as IsoDate, week * 7);
    return { startsAt: zonedInstant(date, ask.start, timeZone), endsAt: zonedInstant(date, ask.end, timeZone) };
  });
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const minutesOf = (span: Span) => Math.round((span.endsAt.getTime() - span.startsAt.getTime()) / 60_000);

/** Pence for these sessions at this hourly rate, rounded once. */
export function quote(sessions: readonly Span[], rate: number): number {
  const minutes = sessions.reduce((sum, span) => sum + minutesOf(span), 0);
  return Math.round((rate * minutes) / 60);
}

/** "3 hours", "1 hour 30 minutes", "45 minutes". */
export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const h = hours === 0 ? "" : `${hours} hour${hours === 1 ? "" : "s"}`;
  const m = rest === 0 ? "" : `${rest} minute${rest === 1 ? "" : "s"}`;
  return [h, m].filter(Boolean).join(" ") || "0 minutes";
}

export function rateFor(room: { hourlyRate: number; communityRate: number }, community: boolean): number {
  return community ? room.communityRate : room.hourlyRate;
}

/** "HIRE-0042" */
export const invoiceReference = (number: number) => `HIRE-${String(number).padStart(4, "0")}`;

const MOVES: Record<HireStatus, HireStatus[]> = {
  ENQUIRY: ["CONFIRMED", "DECLINED"],
  CONFIRMED: ["CANCELLED"],
  DECLINED: ["ENQUIRY"],
  CANCELLED: ["ENQUIRY"],
};

/** What stops a hire moving, or null. */
export function moveProblem(input: { from: HireStatus; to: HireStatus; rate: number | null; sessions: number; invoiced: boolean }): string | null {
  const { from, to } = input;
  if (from === to) return null;
  if (!MOVES[from].includes(to)) return `A hire that's ${STATUS_LABELS[from].toLowerCase()} can't be marked ${STATUS_LABELS[to].toLowerCase()}.`;
  if (to === "CONFIRMED" && input.rate === null) return "Set the rate first.";
  if (to === "CONFIRMED" && input.sessions === 0) return "There are no dates to confirm.";
  if (to === "ENQUIRY" && input.invoiced) return "It's been invoiced. Start a new hire instead.";
  return null;
}

/** What stops an invoice being raised, or null. */
export function invoiceProblem(input: { status: HireStatus; rate: number | null; invoiced: boolean; sessions: number }): string | null {
  if (input.invoiced) return "It's already been invoiced.";
  if (input.status !== "CONFIRMED") return "Confirm the hire first.";
  if (input.rate === null) return "Set the rate first.";
  if (input.sessions === 0) return "There's nothing to invoice.";
  return null;
}

const DEPOSIT_MOVES: Record<DepositState, DepositState[]> = {
  NONE: ["HELD"],
  HELD: ["RETURNED", "KEPT", "NONE"],
  RETURNED: ["HELD"],
  KEPT: ["HELD"],
};

/**
 * What stops a deposit moving, or null. Taken, then returned or kept; each
 * step can be undone one step back, to put a mistake right.
 */
export function depositProblem(input: {
  from: DepositState;
  to: DepositState;
  amount: number;
  on: IsoDate | null;
  paidOn: IsoDate | null;
  note: string | null;
  today: IsoDate;
}): string | null {
  const { from, to } = input;
  if (from === to) return null;
  if (!DEPOSIT_MOVES[from].includes(to)) return `A deposit that's ${DEPOSIT_LABELS[from].toLowerCase()} can't be marked ${DEPOSIT_LABELS[to].toLowerCase()}.`;
  if (to === "HELD" && from === "NONE" && input.amount <= 0) return "Set the deposit first.";
  if ((to === "HELD" && from === "NONE") || to === "RETURNED" || to === "KEPT") {
    if (!input.on) return "Give the date.";
    if (compareIsoDates(input.on, input.today) > 0) return "That date hasn't come yet.";
  }
  if ((to === "RETURNED" || to === "KEPT") && input.paidOn && input.on && compareIsoDates(input.on, input.paidOn) < 0) {
    return "It can't be settled before it was taken.";
  }
  if (to === "KEPT" && !input.note?.trim()) return "Say why it's being kept.";
  return null;
}

/** What hires put in the accounts: paid invoices, and deposits kept. A deposit held or returned is never income. */
export function hireReceipts(
  hires: readonly {
    fundId: string | null;
    invoiceAmount: number | null;
    paidOn: Date | null;
    deposit: number;
    depositState: DepositState;
    depositSettledOn: Date | null;
  }[],
): OtherReceiptIn[] {
  const receipts: OtherReceiptIn[] = [];
  for (const hire of hires) {
    if (hire.paidOn && hire.invoiceAmount) {
      receipts.push({ fundId: hire.fundId, amount: hire.invoiceAmount, receivedOn: toIsoDate(hire.paidOn), line: HIRE_LINE });
    }
    if (hire.depositState === "KEPT" && hire.depositSettledOn && hire.deposit > 0) {
      receipts.push({ fundId: hire.fundId, amount: hire.deposit, receivedOn: toIsoDate(hire.depositSettledOn), line: HIRE_LINE });
    }
  }
  return receipts;
}

/**
 * When a room is taken, for the public page: merged, clipped to the window,
 * and with nothing about whose booking it is.
 */
export function busySpans(bookings: readonly Span[], from: Date, to: Date): { startsAt: string; endsAt: string }[] {
  const clipped = bookings
    .filter((booking) => booking.startsAt < to && booking.endsAt > from)
    .map((booking) => ({
      startsAt: Math.max(booking.startsAt.getTime(), from.getTime()),
      endsAt: Math.min(booking.endsAt.getTime(), to.getTime()),
    }))
    .sort((a, b) => a.startsAt - b.startsAt);
  const merged: { startsAt: number; endsAt: number }[] = [];
  for (const span of clipped) {
    const last = merged[merged.length - 1];
    if (last && span.startsAt <= last.endsAt) last.endsAt = Math.max(last.endsAt, span.endsAt);
    else merged.push({ ...span });
  }
  return merged.map((span) => ({ startsAt: new Date(span.startsAt).toISOString(), endsAt: new Date(span.endsAt).toISOString() }));
}

/** A key still with a hirer a fortnight after their last booking, with nothing more booked. */
export function keyOverdue(input: { lastEnd: Date | null; hasFuture: boolean; now: Date }): boolean {
  if (input.hasFuture || !input.lastEnd) return false;
  return input.now.getTime() - input.lastEnd.getTime() > KEY_GRACE_DAYS * 86_400_000;
}

/** The first day of the week a date is in, Monday-first, for the availability grid. */
export function weekStart(date: IsoDate): IsoDate {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  return addIsoDays(date, -weekday);
}
