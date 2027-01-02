import type { CareSituation } from "@prisma/client";
import { addIsoDays, compareIsoDates, formatIsoDate, isoDayDifference, weekdayName, type IsoDate } from "@/lib/dates";

/**
 * Pastoral care: who is being looked after, how often they're visited, whose
 * turn it is, and the reminders after a death. The rules, apart from the
 * database (lib/pastoral-query.ts).
 *
 * Two audiences, kept apart on purpose. The care team sees who needs a visit,
 * where, when and whose turn it is — what a visitor needs. Why somebody is on
 * the list, in any detail, is in the pastoral leads' notes, which visitors can
 * add to but never read.
 */

export type { CareSituation };

export const SITUATION_LABELS: Record<CareSituation, string> = {
  HOSPITAL: "In hospital",
  HOUSEBOUND: "Housebound",
  CARE_HOME: "In a care home",
  BEREAVED: "Bereaved",
  ILLNESS: "Unwell at home",
  OTHER: "Other",
};

/** How often visits are offered, in days. Anything from 1 to 90 is accepted. */
export const VISIT_CHOICES = [
  { days: 7, label: "Every week" },
  { days: 14, label: "Every fortnight" },
  { days: 28, label: "Every four weeks" },
  { days: 56, label: "Every eight weeks" },
] as const;

export const COMMUNION_CHOICES = [
  { days: 14, label: "Every fortnight" },
  { days: 28, label: "Every four weeks" },
] as const;

export function everyLabel(days: number): string {
  return [...VISIT_CHOICES, ...COMMUNION_CHOICES].find((choice) => choice.days === days)?.label ?? `Every ${days} days`;
}

/** When the next visit is due: a visit interval after the last one, or the day care started. */
export function nextVisitDue({ startedOn, lastVisitOn, everyDays }: { startedOn: IsoDate; lastVisitOn: IsoDate | null; everyDays: number }): IsoDate {
  return lastVisitOn ? addIsoDays(lastVisitOn, everyDays) : startedOn;
}

export type VisitState = "overdue" | "due" | "soon" | "later";

/** Overdue once the day has passed; "soon" within three days. */
export function visitState(due: IsoDate, today: IsoDate): VisitState {
  const days = isoDayDifference(today, due);
  if (days < 0) return "overdue";
  if (days === 0) return "due";
  if (days <= 3) return "soon";
  return "later";
}

/** "Visit due today", "Next visit Friday", "Visit was due Dec 20". */
export function dueLine(due: IsoDate, today: IsoDate, what = "visit"): string {
  const days = isoDayDifference(today, due);
  const Cap = `${what[0].toUpperCase()}${what.slice(1)}`;
  if (days === 0) return `${Cap} due today`;
  if (days === 1) return `Next ${what} tomorrow`;
  if (days > 1 && days < 7) return `Next ${what} ${weekdayName(due)}`;
  if (days >= 7) return `Next ${what} ${formatIsoDate(due, { weekday: false, year: due.slice(0, 4) !== today.slice(0, 4) })}`;
  if (days === -1) return `${Cap} was due yesterday`;
  return `${Cap} was due ${formatIsoDate(due, { weekday: false, year: due.slice(0, 4) !== today.slice(0, 4) })}`;
}

export const STATE_LABELS: Record<VisitState, string> = { overdue: "Overdue", due: "Due today", soon: "Due soon", later: "" };

/**
 * Whose turn it is to visit: the next on the rota after whoever visited last.
 * If the last visitor isn't on the rota (a lead called in, or somebody left
 * it), the first on the rota goes next. Nobody on the rota, nobody's turn.
 */
export function whoseTurn(rota: readonly string[], lastVisitorId: string | null): string | null {
  if (rota.length === 0) return null;
  const at = lastVisitorId ? rota.indexOf(lastVisitorId) : -1;
  return rota[(at + 1) % rota.length];
}

/** When home communion is next due, or null if they don't receive it at home. */
export function communionDue({
  everyDays,
  lastCommunionOn,
  startedOn,
}: {
  everyDays: number | null;
  lastCommunionOn: IsoDate | null;
  startedOn: IsoDate;
}): IsoDate | null {
  if (everyDays === null) return null;
  return lastCommunionOn ? addIsoDays(lastCommunionOn, everyDays) : startedOn;
}

/** Calendar months after a day; a day past the end of a shorter month lands on its last day. */
export function addIsoMonths(value: IsoDate, months: number): IsoDate {
  const [year, month, day] = value.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

export type MilestoneKey = "month" | "six-months" | "year";

const MILESTONES: { key: MilestoneKey; months: number; words: string }[] = [
  { key: "month", months: 1, words: "a month" },
  { key: "six-months", months: 6, words: "six months" },
  { key: "year", months: 12, words: "a year" },
];

/** The three reminders after a death, and their dates. */
export function milestones(bereavementOn: IsoDate): { key: MilestoneKey; on: IsoDate; label: string }[] {
  return MILESTONES.map(({ key, months, words }) => ({
    key,
    on: addIsoMonths(bereavementOn, months),
    label: `${words[0].toUpperCase()}${words.slice(1)}`,
  }));
}

/** How late a reminder may still go: a missed night's run catches up, a date typed in months later doesn't. */
export const MILESTONE_GRACE_DAYS = 7;

/** The reminders due today and not yet sent. */
export function dueMilestones({ bereavementOn, sent, today }: { bereavementOn: IsoDate; sent: readonly string[]; today: IsoDate }): MilestoneKey[] {
  return milestones(bereavementOn)
    .filter(({ key, on }) => !sent.includes(key) && compareIsoDates(on, today) <= 0 && isoDayDifference(on, today) <= MILESTONE_GRACE_DAYS)
    .map(({ key }) => key);
}

/** The reminder itself: the person's name, and nothing of why. */
export function milestoneNotice(key: MilestoneKey, name: string): { title: string; body: string } {
  const words = MILESTONES.find((entry) => entry.key === key)!.words;
  return { title: name, body: `It's ${words} since the bereavement. A call or a visit would be welcome.` };
}

export function visitNotice({ name, turn, communion }: { name: string; turn: "yours" | "nobody"; communion: boolean }): { title: string; body: string } {
  const body = turn === "yours" ? "It's your turn to visit." : "Nobody is on the rota to visit.";
  return { title: `Visit due: ${name}`, body: communion ? `${body} Home communion is due too.` : body };
}

/** Why a case can't be saved as it stands, or null. */
export function caseProblem({
  situation,
  startedOn,
  bereavementOn,
  visitEveryDays,
  communionEveryDays,
  today,
}: {
  situation: CareSituation;
  startedOn: IsoDate;
  bereavementOn: IsoDate | null;
  visitEveryDays: number;
  communionEveryDays: number | null;
  today: IsoDate;
}): string | null {
  if (compareIsoDates(startedOn, today) > 0) return "Care can't start in the future.";
  if (situation === "BEREAVED" && !bereavementOn) return "Give the date of the death — the reminders are counted from it.";
  if (bereavementOn && compareIsoDates(bereavementOn, today) > 0) return "The date of the death can't be in the future.";
  if (!Number.isInteger(visitEveryDays) || visitEveryDays < 1 || visitEveryDays > 90) return "Visits need to be between every day and every 90 days.";
  if (communionEveryDays !== null && (!Number.isInteger(communionEveryDays) || communionEveryDays < 7 || communionEveryDays > 90)) {
    return "Home communion needs to be between every week and every 90 days.";
  }
  return null;
}
