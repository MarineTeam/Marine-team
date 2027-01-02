import type { RetentionKind } from "@prisma/client";

/**
 * How long personal data is kept: the rules, apart from the database.
 *
 * Data protection law expects personal data not to be kept for longer than it
 * is needed, and until this the app kept everything for ever: every prayer
 * request, every connect card, every text, every chat message. This lets the
 * church decide, kind by kind, how long each is kept, and deletes what is
 * older every night.
 *
 * Three things shape it:
 *
 *  - **Nothing goes until somebody decides.** Every kind starts at "keep". A
 *    deploy never deletes anything; a person choosing a period does.
 *  - **Some records are not on the list at all**, because deleting them by age
 *    would be wrong whatever anybody chose — see `NOT_COVERED`. The screen
 *    says which, and why, so their absence reads as a decision.
 *  - **Only what is finished is deleted.** An open follow-up, an unanswered
 *    report, an event still to happen: those are in use, however old.
 */

export type RetentionKindInfo = {
  kind: RetentionKind;
  label: string;
  /** What exactly is deleted, in a sentence a trustee would understand. */
  covers: string;
  /** The shortest period allowed. */
  minMonths: number;
  /** A sensible starting point, offered first — not applied. */
  suggestedMonths: number;
};

export const RETENTION_KINDS: readonly RetentionKindInfo[] = [
  {
    kind: "PRAYER_REQUESTS",
    label: "Prayer requests",
    covers: "Requests on the prayer wall, answered or not, and the record of who prayed for them — counted from when they were posted.",
    minMonths: 1,
    suggestedMonths: 12,
  },
  {
    kind: "FORM_SUBMISSIONS",
    label: "Form responses",
    covers: "Answers to forms and connect cards, counted from when they were sent. Export anything you need to keep first.",
    minMonths: 1,
    suggestedMonths: 24,
  },
  {
    kind: "EVENT_REGISTRATIONS",
    label: "Event sign-ups",
    covers: "Names, emails and phone numbers given when signing up — for events that ended that long ago. The events themselves stay.",
    minMonths: 1,
    suggestedMonths: 12,
  },
  {
    kind: "GROUP_MESSAGES",
    label: "Small group messages",
    covers: "Messages in a small group's conversation, counted from when they were written.",
    minMonths: 1,
    suggestedMonths: 12,
  },
  {
    kind: "LIVE_CHAT",
    label: "Live chat",
    covers: "Messages written in the chat beside a live stream.",
    minMonths: 1,
    suggestedMonths: 3,
  },
  {
    kind: "TEXT_MESSAGES",
    label: "Text messages",
    covers: "Texts sent to and received from the church's number, in the replies inbox.",
    minMonths: 1,
    suggestedMonths: 12,
  },
  {
    kind: "ANNOUNCEMENT_DELIVERIES",
    label: "Who announcements went to",
    covers: "The list of addresses and numbers each announcement and weekly email was sent to. The announcement itself stays.",
    minMonths: 1,
    suggestedMonths: 6,
  },
  {
    kind: "INBOX",
    label: "Members' inboxes",
    covers: "Notifications in members' own inboxes, read or not.",
    minMonths: 1,
    suggestedMonths: 6,
  },
  {
    kind: "FEEDBACK",
    label: "Tell us reports",
    covers: "Problems and ideas that have been dealt with — fixed, done, turned down or merged — counted from when they were dealt with. Open ones are never deleted.",
    minMonths: 1,
    suggestedMonths: 12,
  },
  {
    kind: "FOLLOW_UPS",
    label: "Finished follow-ups",
    covers: "Follow-ups marked done or decided against, counted from when they were closed. Open ones are never deleted.",
    minMonths: 1,
    suggestedMonths: 24,
  },
  {
    kind: "PASTORAL_CARE",
    label: "Pastoral care",
    covers:
      "People taken off the care list, with their visits and the pastoral leads' notes — counted from when they were taken off. Somebody bereaved stays until the reminder a year after the death has gone.",
    minMonths: 1,
    suggestedMonths: 24,
  },
  {
    kind: "HIRE_ENQUIRIES",
    label: "Hall hire that came to nothing",
    covers:
      "Hire enquiries declined, and hires cancelled, with no invoice raised and no deposit still held or kept — counted from when they were last changed. Anything with money on it stays: it's in the accounts.",
    minMonths: 1,
    suggestedMonths: 12,
  },
  {
    kind: "TRIP_SIGNUPS",
    label: "Youth trip sign-ups",
    covers:
      "Who went on a trip, with the parent's consent and contact details — counted from the trip's last day. The medical details went long before, a fortnight or so after each trip. Payments stay: they're in the accounts.",
    minMonths: 6,
    suggestedMonths: 36,
  },
];

/**
 * What is deliberately not deleted by age, and why — shown on the screen, so
 * their absence is a decision anybody can read rather than an oversight.
 */
export const NOT_COVERED: readonly { label: string; why: string }[] = [
  {
    label: "Gifts, Gift Aid declarations and claims",
    why: "HMRC expects these to be kept for years after the claim, and statements and the annual accounts are built from them.",
  },
  {
    label: "Ticket payments",
    why: "They are the church's accounts, kept like gifts. Deleting old sign-ups leaves the record of what was paid, and by whom, in place.",
  },
  {
    label: "Children's check-in records",
    why: "Safeguarding guidance commonly asks for records of children's activities to be kept for many years. Agree a period with your safeguarding lead rather than letting a setting decide.",
  },
  {
    label: "Safeguarding clearances",
    why: "They are the record that somebody's check was seen; that has to outlast the clearance itself.",
  },
  {
    label: "The registers of baptisms, weddings and funerals",
    why: "They are the church's permanent record, like the paper books they replace. Enquiries and their fees stay too: the fees are in the accounts.",
  },
  {
    label: "The membership roll",
    why: "Its whole purpose is to say who was a member on any past date.",
  },
  {
    label: "People and households",
    why: "A person's record goes when they are removed, not because it is old — and removing it takes their data with it.",
  },
  {
    label: "The audit log",
    why: "It is the record of who changed what, including what this screen deleted.",
  },
];

/** The periods offered, from a month to ten years. */
export const MONTH_CHOICES = [1, 3, 6, 12, 18, 24, 36, 60, 72, 120] as const;

export function infoFor(kind: RetentionKind): RetentionKindInfo {
  const info = RETENTION_KINDS.find((entry) => entry.kind === kind);
  if (!info) throw new Error(`Unknown retention kind ${kind}`);
  return info;
}

/** Why a period can't be used for a kind, or null if it can. Null months is "keep", always allowed. */
export function periodProblem(kind: RetentionKind, months: number | null): string | null {
  if (months === null) return null;
  if (!Number.isInteger(months) || months < 1) return "Choose a whole number of months.";
  const { minMonths, label } = infoFor(kind);
  if (months < minMonths) return `${label} can't be deleted sooner than ${minMonths} months.`;
  if (months > 1200) return "That is longer than anybody will be checking.";
  return null;
}

/**
 * The date before which records go: `months` calendar months before `now`.
 *
 * Calendar months rather than thirty-day blocks, so "12 months" on the 15th of
 * March means the 15th of last March. A day past the end of a shorter month
 * lands on its last day — 31 March less a month is 28 or 29 February, not
 * 3 March.
 */
export function cutoffFor(now: Date, months: number): Date {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() - months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(now.getUTCDate(), lastDay),
      now.getUTCHours(),
      now.getUTCMinutes(),
      now.getUTCSeconds(),
      now.getUTCMilliseconds(),
    ),
  );
}

/** "12 months", "1 month", "Keep". */
export function periodLabel(months: number | null): string {
  if (months === null) return "Keep";
  if (months % 12 === 0 && months >= 24) return `${months / 12} years`;
  return months === 1 ? "1 month" : `${months} months`;
}
