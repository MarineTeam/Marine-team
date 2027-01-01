import { addIsoDays, isoDayDifference, type IsoDate } from "@/lib/dates";

/**
 * Reading plans: the rules, with no database in them.
 *
 * A plan is numbered days, each with passages — "Genesis 1–2; Psalm 1" — and
 * sometimes a line to read alongside. Somebody reading it has a day one, and
 * from that, today is day N. They tick what they've read, in any order,
 * because real reading isn't a streak: people miss a Tuesday and catch up on
 * Saturday, and a plan that treats that as failure is a plan they stop.
 *
 * So nothing here punishes a gap. "Behind" is a count shown plainly, the next
 * thing to read is the first unticked day rather than today's, and finishing
 * late is still finishing.
 */

/** A year and a bit. Longer is a typo, or a different kind of document. */
export const MAX_DAYS = 400;
const MAX_PASSAGES = 300;
const MAX_NOTE = 500;

/** What marks a catch-up day in the editor: a line with nothing to read. */
export const CATCH_UP = "-";

export type PlanDay = { passages: string; note: string | null };

/**
 * Days from the editor's text box: one line a day.
 *
 *     Genesis 1–2; Psalm 1
 *     Genesis 3–4 | Who is the first to ask a question in the Bible?
 *     -
 *
 * Anything after a `|` is that day's note. A line that is just `-` is a
 * catch-up day. Blank lines are ignored, so a plan can be spaced out into
 * weeks to make it readable — the numbering counts days, not lines.
 *
 * One text box rather than a form per day because plans are long — a year is
 * 365 rows — and are usually pasted from somewhere that already has them.
 */
export function parseDays(text: string): { days: PlanDay[]; problems: string[] } {
  const days: PlanDay[] = [];
  const problems: string[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const bar = line.indexOf("|");
    const passages = (bar === -1 ? line : line.slice(0, bar)).trim();
    const note = bar === -1 ? "" : line.slice(bar + 1).trim();
    const where = `Line ${index + 1}`;

    if (passages.length > MAX_PASSAGES) {
      problems.push(`${where}: that's too long for one day's reading.`);
      return;
    }
    if (note.length > MAX_NOTE) {
      problems.push(`${where}: the note is too long — keep it under ${MAX_NOTE} characters.`);
      return;
    }
    if (!passages && note) {
      problems.push(`${where}: there's a note but nothing to read. Use "${CATCH_UP}" for a catch-up day.`);
      return;
    }
    days.push({ passages: passages === CATCH_UP ? "" : passages, note: note || null });
  });

  if (days.length > MAX_DAYS) {
    problems.push(`That's ${days.length} days; a plan can have at most ${MAX_DAYS}.`);
  }
  return { days, problems };
}

/** The editor's text box, back from the days. `parseDays(daysText(d))` is `d`. */
export function daysText(days: readonly PlanDay[]): string {
  return days
    .map((day) => {
      const passages = day.passages || CATCH_UP;
      return day.note ? `${passages} | ${day.note}` : passages;
    })
    .join("\n");
}

/** "Genesis 1–2; Psalm 1" → ["Genesis 1–2", "Psalm 1"]. */
export function splitPassages(passages: string): string[] {
  return passages
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * The book a passage is in: "1 John 3:16" → "1 John", "Song of Songs 2" →
 * "Song of Songs", "Psalm 23" → "Psalm".
 *
 * Read word by word rather than with a pattern: the book is every word up to
 * the first that starts with a digit — except that a book's own name may
 * start with one ("1 John"), which is a lone number followed by a word.
 */
export function bookOf(passage: string): string {
  const words = passage.trim().split(/\s+/).filter(Boolean);
  const book: string[] = [];
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index];
    const startsWithDigit = word.charCodeAt(0) >= 48 && word.charCodeAt(0) <= 57;
    const numberedBook = index === 0 && /^\d$/.test(word) && /^[A-Za-z]/.test(words[1] ?? "");
    if (startsWithDigit && !numberedBook) break;
    book.push(word);
  }
  return book.join(" ");
}

/**
 * Two ways of writing a book's name, compared as the same book: case and
 * spacing aside, and "Psalms" being "Psalm" — the one plural everybody
 * writes both ways.
 */
export function bookKey(book: string): string {
  const key = book.trim().toLowerCase().split(/\s+/).join(" ");
  return key === "psalms" ? "psalm" : key;
}

/** The translations offered. Codes are Bible Gateway's. */
export const VERSIONS: readonly { code: string; name: string }[] = [
  { code: "NIVUK", name: "New International Version (UK)" },
  { code: "NRSVA", name: "New Revised Standard Version (Anglicised)" },
  { code: "ESVUK", name: "English Standard Version (UK)" },
  { code: "NLT", name: "New Living Translation" },
  { code: "CSB", name: "Christian Standard Bible" },
  { code: "KJV", name: "King James Version" },
  { code: "MSG", name: "The Message" },
];

export function isVersion(code: string | null): boolean {
  return code === null || VERSIONS.some((version) => version.code === code);
}

/** Where a passage can be read, in the plan's translation. */
export function readingLink(passage: string, version: string | null): string | null {
  if (!version || !isVersion(version)) return null;
  const search = encodeURIComponent(passage.trim());
  return `https://www.biblegateway.com/passage/?search=${search}&version=${version}`;
}

/**
 * Which day of the plan a calendar day is, counting day one as 1. Zero or
 * less means it hasn't started yet.
 */
export function dayNumber(startedOn: IsoDate, today: IsoDate): number {
  return isoDayDifference(startedOn, today) + 1;
}

/** The calendar day a plan day falls on. */
export function dateOfDay(startedOn: IsoDate, day: number): IsoDate {
  return addIsoDays(startedOn, day - 1);
}

export type Progress = {
  /** Days with something to read. Catch-up days don't count. */
  total: number;
  /** Of those, how many are ticked. */
  read: number;
  /**
   * Days before today with something to read and no tick. Today isn't
   * counted — first thing in the morning nobody is behind on it yet — unless
   * the plan has ended, when everything left unread is.
   */
  behind: number;
  /** Today's day number, clamped to the plan (0 before it starts). */
  today: number;
  /** The first unticked day with something to read — what to open next. */
  next: number | null;
  finished: boolean;
  /** Whole percent read, for a bar. */
  percent: number;
};

/**
 * Where somebody is.
 *
 * Ticks on days the plan no longer has (an organiser shortened it) are
 * ignored rather than counted, so the numbers can never say more was read
 * than there is to read.
 */
export function progressOf(
  days: readonly { day: number; passages: string }[],
  done: readonly number[],
  todayNumber: number,
): Progress {
  const reading = days.filter((day) => day.passages.trim() !== "").map((day) => day.day);
  const ticked = new Set(done);
  const read = reading.filter((day) => ticked.has(day)).length;
  const length = days.reduce((max, day) => Math.max(max, day.day), 0);
  const today = Math.max(0, Math.min(todayNumber, length));
  const past = todayNumber > length ? length : today - 1;
  const behind = reading.filter((day) => day <= past && !ticked.has(day)).length;
  const next = reading.find((day) => !ticked.has(day)) ?? null;
  return {
    total: reading.length,
    read,
    behind,
    today,
    next,
    finished: reading.length > 0 && read === reading.length,
    percent: reading.length === 0 ? 0 : Math.floor((read / reading.length) * 100),
  };
}

/** One line on how it's going, as the plan page and the list say it. */
export function progressLine(progress: Progress, todayNumber: number, length: number): string {
  if (progress.finished) return "Finished — every day read.";
  if (todayNumber < 1) {
    const wait = 1 - todayNumber;
    return wait === 1 ? "Starts tomorrow." : `Starts in ${wait} days.`;
  }
  const where = todayNumber > length ? `The plan has ended` : `Day ${todayNumber} of ${length}`;
  if (progress.behind === 0) return `${where} · up to date.`;
  return `${where} · ${progress.behind} ${progress.behind === 1 ? "day" : "days"} to catch up on.`;
}

/**
 * When somebody starting now would start: the plan's own date if it has one,
 * otherwise today. Starting a shared plan late still lines everybody's day
 * numbers up — they simply begin behind.
 */
export function startFor(plan: { startsOn: IsoDate | null }, today: IsoDate): IsoDate {
  return plan.startsOn ?? today;
}

/** The morning nudge, for one person's plans with something to read today. */
export function reminderFor(
  readings: readonly { title: string; passages: string; slug: string }[],
): { title: string; body: string; url: string } | null {
  if (readings.length === 0) return null;
  if (readings.length === 1) {
    const [only] = readings;
    return { title: `Today's reading: ${only.passages}`, body: only.title, url: `/plans/${only.slug}` };
  }
  return {
    title: `Today's readings, from ${readings.length} plans`,
    body: readings.map((reading) => reading.passages).join(" · "),
    url: "/plans",
  };
}
