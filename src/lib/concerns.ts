/**
 * The rules for safeguarding concerns. No database here — see
 * concerns-query.ts.
 *
 * What this is careful about:
 *
 *   1. **Only named leads read a concern.** Not the admin role, not a grant:
 *      a lead is a person somebody named, and every change to who the leads
 *      are is told to all of them.
 *   2. **The reporter can leave a lead off.** A concern about one of the
 *      leads must not go to them, and a lead left off can never be shared in.
 *   3. **What was written is never edited.** The account is as the reporter
 *      wrote it; everything after it is an entry, added and never changed.
 *   4. **Nothing is deleted on its own.** A closed concern has a date it comes
 *      up for review, and a lead decides.
 */

import { compareIsoDates, type IsoDate } from "@/lib/dates";

export type ConcernAbout = "CHILD" | "ADULT" | "UNSURE";
export type ConcernStatus = "OPEN" | "REFERRED" | "MONITORING" | "CLOSED";
export type ConcernEntryKind = "NOTE" | "ACTION" | "CONTACT" | "REFERRAL" | "DECISION" | "REPORTER" | "SYSTEM";

/** What a lead can add by hand. The rest the app writes. */
export const LEAD_ENTRY_KINDS = ["NOTE", "ACTION", "CONTACT", "REFERRAL", "DECISION"] as const;

/** A concern nobody has opened is chased after this long… */
export const CHASE_AFTER_MS = 12 * 60 * 60_000;
/** …and not again for this long. */
export const CHASE_EVERY_MS = 20 * 60 * 60_000;

/** The next reference this year: SC-2027-001, SC-2027-002… */
export function nextReference(year: number, taken: readonly string[]): string {
  const prefix = `SC-${year}-`;
  const highest = taken
    .filter((reference) => reference.startsWith(prefix))
    .map((reference) => Number(reference.slice(prefix.length)))
    .filter((n) => Number.isInteger(n))
    .reduce((max, n) => Math.max(max, n), 0);
  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}

/**
 * Whether somebody may read a concern. They must be a lead now, not left off
 * by the reporter, and either one it went to — or, when none of the leads it
 * went to is a lead any more, any current lead, so a record doesn't become
 * unreadable because the people it went to have moved on.
 */
export function mayRead(input: {
  isLead: boolean;
  access: { excluded: boolean } | null;
  anyRecipientStillLead: boolean;
}): boolean {
  if (!input.isLead) return false;
  if (input.access?.excluded) return false;
  if (input.access) return true;
  return !input.anyRecipientStillLead;
}

/** Why a concern can't be sent as it stands, or null. */
export function raiseProblem(input: {
  account: string;
  recipients: readonly string[];
  leads: readonly string[];
}): string | null {
  if (input.leads.length === 0) {
    return "Nobody has been named to receive concerns here yet. Please use the contact below, or speak to the minister.";
  }
  if (input.account.trim().length < 10) return "Say what you saw or heard, in your own words.";
  if (input.recipients.length === 0) return "Choose at least one person to send it to.";
  if (input.recipients.some((id) => !input.leads.includes(id))) return "That person doesn't receive concerns.";
  return null;
}

function addYears(date: IsoDate, years: number): IsoDate {
  const [y, m, d] = date.split("-").map(Number);
  const year = y + years;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const day = m === 2 && d === 29 && !leap ? 28 : d;
  return `${year}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * When a closed concern should come up for review, as a starting point for
 * the lead: long for a child, because the record may matter when they are
 * grown; longer than an adult's for an allegation against a worker. A
 * suggestion — a denomination's own guidance wins, and the lead sets the date.
 */
export function suggestedKeepUntil(input: { about: ConcernAbout; aboutWorker: boolean; closedOn: IsoDate }): IsoDate {
  const years = Math.max(input.about === "ADULT" ? 6 : 25, input.aboutWorker ? 10 : 0);
  return addYears(input.closedOn, years);
}

/** Whether a keep-until date is acceptable when closing: not before today. */
export function keepUntilProblem(keepUntil: IsoDate, today: IsoDate): string | null {
  return compareIsoDates(keepUntil, today) < 0 ? "The review date can't be in the past." : null;
}

/** Concerns nobody has opened, due a reminder to the leads. */
export function chaseDue<T extends { status: ConcernStatus; acknowledgedAt: Date | null; createdAt: Date; lastChasedAt: Date | null }>(
  concerns: readonly T[],
  now: Date,
): T[] {
  return concerns.filter(
    (concern) =>
      concern.status !== "CLOSED" &&
      !concern.acknowledgedAt &&
      now.getTime() - concern.createdAt.getTime() >= CHASE_AFTER_MS &&
      (!concern.lastChasedAt || now.getTime() - concern.lastChasedAt.getTime() >= CHASE_EVERY_MS),
  );
}

/** Whether a closed concern has reached its review date. */
export function reviewDue(concern: { status: ConcernStatus; keepUntil: IsoDate | null }, today: IsoDate): boolean {
  return concern.status === "CLOSED" && concern.keepUntil !== null && compareIsoDates(concern.keepUntil, today) <= 0;
}

/** What the reporter is told — whether it has been read, and no more. */
export function reporterLine(acknowledgedAt: Date | null): string {
  return acknowledgedAt ? "A safeguarding lead has read this." : "Sent. It hasn't been opened yet.";
}

/** The notification a lead gets. Nothing in it that means anything on a lock screen. */
export function leadNotice(input: { immediateDanger: boolean; chase?: boolean }): { title: string; body: string } {
  if (input.chase) return { title: "A safeguarding concern hasn't been read", body: "It was raised over 12 hours ago. Open it in the app." };
  return {
    title: input.immediateDanger ? "Urgent: a safeguarding concern" : "A safeguarding concern has been raised",
    body: "Open it in the app.",
  };
}

/** What every lead is told when the leads change. */
export function leadChangeLine(input: { name: string; change: "added" | "removed" | "deputy" | "lead"; by: string }): string {
  switch (input.change) {
    case "added":
      return `${input.name} can now read safeguarding concerns. Added by ${input.by}.`;
    case "removed":
      return `${input.name} can no longer read safeguarding concerns. Removed by ${input.by}.`;
    case "deputy":
      return `${input.name} is now a deputy safeguarding lead. Changed by ${input.by}.`;
    case "lead":
      return `${input.name} is now a safeguarding lead. Changed by ${input.by}.`;
  }
}

export const ABOUT_LABELS: Record<ConcernAbout, string> = {
  CHILD: "A child or young person",
  ADULT: "An adult",
  UNSURE: "Not sure",
};

export const STATUS_LABELS: Record<ConcernStatus, string> = {
  OPEN: "Open",
  REFERRED: "Referred",
  MONITORING: "Monitoring",
  CLOSED: "Closed",
};

export const ENTRY_LABELS: Record<ConcernEntryKind, string> = {
  NOTE: "Note",
  ACTION: "Action taken",
  CONTACT: "Spoke to",
  REFERRAL: "Referred to",
  DECISION: "Decision",
  REPORTER: "From the person who raised it",
  SYSTEM: "Record",
};
