import type { SignupKind } from "@prisma/client";
import { addIsoDays, compareIsoDates, isIsoDate, isoDateRange, type IsoDate } from "@/lib/dates";

/**
 * Sign-up sheets and meal trains — the rules, with no database anywhere near
 * them.
 *
 * A sheet is a list of slots, each with a number of places: "bring a dessert
 * (6)", "set up chairs 9–10am (4)". Events only ever asked "are you coming?";
 * this is the other question a church asks every week, "who is doing what?".
 *
 * A meal train is a sheet spread over dates for one household — after a
 * birth, an illness, a death. It carries the one thing a sheet doesn't: where
 * to take the food. That is handled the way the household rules handle an
 * address (see lib/households.ts), with one deliberate widening:
 *
 *   **The delivery details go to the household, the office, and people with a
 *   place on the sheet — and to those only until a week after the last day.**
 *
 * Somebody bringing dinner on Thursday needs the address, so the people with
 * a place get it. Nobody else signed in does, even though the sheet itself is
 * open to every member. And it is typed onto the sheet by whoever organises
 * it, with the family's agreement, never copied in from the household record:
 * a family agreeing to meals has not agreed to have its address handed out
 * for ever.
 */

export const MAX_SLOTS = 200;
export const MAX_PLACES = 500;
export const MAX_LABEL = 120;
export const MAX_NOTE = 200;
/** The longest meal train the generator will lay out. A quarter of a year. */
export const MAX_TRAIN_DAYS = 92;
/** How long after the last day people with a place can still see the details. */
export const DETAILS_KEPT_DAYS = 7;

export type SlotInput = {
  /** Present for a slot that already exists. */
  id?: string;
  label: string;
  on: IsoDate | null;
  places: number;
};

export type SlotProblem = { index: number; message: string };

export type SlotCheck = { ok: true; slots: SlotInput[] } | { ok: false; problems: SlotProblem[] };

/**
 * Whether a list of slots can be saved, given how many people already hold a
 * place in each existing one.
 *
 * Nothing is saved unless every slot is right, and the answer names each slot
 * that isn't, so the organiser fixes them all in one go. Two rules protect the
 * people already on the sheet: a slot can't lose places below the number
 * taken, and the check on deleting a slot somebody holds lives with the
 * caller, which knows which ids went missing.
 */
export function checkSlots(
  slots: readonly SlotInput[],
  kind: SignupKind,
  taken: ReadonlyMap<string, number> = new Map(),
): SlotCheck {
  const problems: SlotProblem[] = [];
  if (slots.length === 0) problems.push({ index: -1, message: "Add at least one slot." });
  if (slots.length > MAX_SLOTS) problems.push({ index: -1, message: `A sheet can have up to ${MAX_SLOTS} slots.` });

  const cleaned: SlotInput[] = slots.map((slot, index) => {
    const label = slot.label.trim().replace(/\s+/g, " ");
    if (!label) problems.push({ index, message: "Say what the slot is for." });
    else if (label.length > MAX_LABEL) problems.push({ index, message: `Keep it under ${MAX_LABEL} characters.` });

    const on = slot.on ? slot.on : null;
    if (on !== null && !isIsoDate(on)) problems.push({ index, message: "That isn't a date." });
    if (on === null && kind === "MEAL_TRAIN") problems.push({ index, message: "Every meal needs a day." });

    if (!Number.isInteger(slot.places) || slot.places < 1) {
      problems.push({ index, message: "A slot needs at least one place." });
    } else if (slot.places > MAX_PLACES) {
      problems.push({ index, message: `Up to ${MAX_PLACES} places.` });
    } else if (slot.id && (taken.get(slot.id) ?? 0) > slot.places) {
      const held = taken.get(slot.id) ?? 0;
      problems.push({
        index,
        message: `${held} people already have a place here. Take some names off before making it smaller.`,
      });
    }
    return { ...(slot.id ? { id: slot.id } : {}), label, on, places: slot.places };
  });

  return problems.length > 0 ? { ok: false, problems } : { ok: true, slots: cleaned };
}

/**
 * The slots for a meal train: one a day, on the weekdays chosen, from the
 * first day to the last. Weekdays are 0 for Sunday to 6 for Saturday, as
 * `Date.getUTCDay` counts them.
 */
export function mealTrainSlots(
  from: IsoDate,
  to: IsoDate,
  weekdays: readonly number[],
  label = "A meal",
): { ok: true; slots: SlotInput[] } | { ok: false; message: string } {
  if (!isIsoDate(from) || !isIsoDate(to)) return { ok: false, message: "Choose a first and a last day." };
  if (compareIsoDates(from, to) > 0) return { ok: false, message: "The last day is before the first." };
  const days = isoDateRange(from, to, MAX_TRAIN_DAYS + 1);
  if (days.length > MAX_TRAIN_DAYS || compareIsoDates(days[days.length - 1], to) !== 0) {
    return { ok: false, message: `A meal train can run for up to ${MAX_TRAIN_DAYS} days. Start another after it.` };
  }
  const chosen = new Set(weekdays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6));
  if (chosen.size === 0) return { ok: false, message: "Choose at least one day of the week." };
  const slots = days
    .filter((day) => chosen.has(new Date(`${day}T12:00:00Z`).getUTCDay()))
    .map((day) => ({ label, on: day, places: 1 }));
  if (slots.length === 0) return { ok: false, message: "None of those weekdays fall between those dates." };
  return { ok: true, slots };
}

/** The last day any slot is for, or null when no slot has a day. */
export function lastDayOf(slots: readonly { on: IsoDate | null }[]): IsoDate | null {
  let last: IsoDate | null = null;
  for (const slot of slots) {
    if (slot.on && (last === null || compareIsoDates(slot.on, last) > 0)) last = slot.on;
  }
  return last;
}

/**
 * Slots in the order people read them: by day, with undated slots after the
 * dated ones, and the organiser's own order within a day.
 */
export function slotsInOrder<T extends { on: IsoDate | null; position: number }>(slots: readonly T[]): T[] {
  return [...slots].sort((a, b) => {
    if (a.on && b.on) {
      const byDay = compareIsoDates(a.on, b.on);
      if (byDay !== 0) return byDay;
    } else if (a.on || b.on) {
      return a.on ? -1 : 1;
    }
    return a.position - b.position;
  });
}

export type SheetState = {
  published: boolean;
  /** When sign-ups close, or null. */
  closesAt: Date | null;
  /** The last dated slot, or null if no slot has a day. */
  lastDay: IsoDate | null;
};

/**
 * Whether anybody can still put their name down or take it off.
 *
 * A sheet whose every day has passed is over even if nobody set a closing
 * time: the alternative is a meal train that stays open for ever.
 */
export function isOpen(sheet: SheetState, today: IsoDate, now: Date = new Date()): boolean {
  if (!sheet.published) return false;
  if (sheet.closesAt && sheet.closesAt.getTime() <= now.getTime()) return false;
  if (sheet.lastDay && compareIsoDates(sheet.lastDay, today) < 0) return false;
  return true;
}

export type SignUpVerdict =
  | { ok: true }
  | { ok: false; reason: "closed" | "past" | "full"; message: string };

/**
 * Whether this person can take a place in this slot.
 *
 * Somebody already on the slot is not refused: putting your name down again
 * is how you change what you said you'd bring. The caller counts places under
 * a row lock, so "full" here is the truth and not a race.
 */
export function signUpVerdict(input: {
  open: boolean;
  slotOn: IsoDate | null;
  places: number;
  taken: number;
  alreadyIn: boolean;
  today: IsoDate;
}): SignUpVerdict {
  if (!input.open) return { ok: false, reason: "closed", message: "This sheet has closed." };
  if (input.slotOn && compareIsoDates(input.slotOn, input.today) < 0) {
    return { ok: false, reason: "past", message: "That day has gone." };
  }
  if (!input.alreadyIn && input.taken >= input.places) {
    return { ok: false, reason: "full", message: "Somebody took the last place just before you." };
  }
  return { ok: true };
}

/**
 * Whether somebody can take their own name off.
 *
 * Until the sheet closes, and never after the day itself has gone: a record of
 * who brought Tuesday's dinner is worth keeping, and un-signing from the past
 * is only ever a mistake.
 */
export function withdrawVerdict(input: { open: boolean; slotOn: IsoDate | null; today: IsoDate }): SignUpVerdict {
  if (!input.open) return { ok: false, reason: "closed", message: "This sheet has closed. Ask whoever runs it." };
  if (input.slotOn && compareIsoDates(input.slotOn, input.today) < 0) {
    return { ok: false, reason: "past", message: "That day has gone." };
  }
  return { ok: true };
}

/**
 * Whether this viewer may be told where to take the meal, and what the family
 * can eat. See the note at the top of this file.
 */
export function canSeeDetails(input: {
  /** Runs sign-up sheets or keeps the people list. */
  manages: boolean;
  /** Lives in the household the sheet is for. */
  ofHousehold: boolean;
  /** Has a place in any slot on this sheet. */
  holdsPlace: boolean;
  lastDay: IsoDate | null;
  today: IsoDate;
}): boolean {
  if (input.manages || input.ofHousehold) return true;
  if (!input.holdsPlace) return false;
  if (input.lastDay === null) return true;
  return compareIsoDates(input.today, addIsoDays(input.lastDay, DETAILS_KEPT_DAYS)) <= 0;
}

/** How full a slot is, as a person says it. */
export function placesLine(taken: number, places: number): string {
  if (taken >= places) return places === 1 ? "Taken" : "Full";
  const left = places - taken;
  if (places === 1) return "Free";
  if (taken === 0) return `${places} places`;
  return `${left} of ${places} places left`;
}

/** The line under a sheet's title in a list: how many places are still free. */
export function sheetLine(slots: readonly { places: number; taken: number }[]): string {
  const places = slots.reduce((sum, slot) => sum + slot.places, 0);
  const taken = slots.reduce((sum, slot) => sum + Math.min(slot.taken, slot.places), 0);
  if (places === 0) return "No slots yet";
  if (taken >= places) return "Every place is taken";
  const left = places - taken;
  return `${left} ${left === 1 ? "place" : "places"} still free`;
}

/** A note as stored: trimmed, single-spaced, and never longer than MAX_NOTE. Empty becomes null. */
export function cleanNote(note: string | null | undefined): string | null {
  const cleaned = (note ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_NOTE);
  return cleaned || null;
}

/** The reminder the day before, as the notification reads. */
export function reminderFor(input: {
  sheetTitle: string;
  slotLabel: string;
  kind: SignupKind;
  note: string | null;
}): { title: string; body: string } {
  const bringing = input.note ? ` You said: ${input.note}.` : "";
  return input.kind === "MEAL_TRAIN"
    ? {
        title: `Tomorrow: ${input.sheetTitle}`,
        body: `You're down for ${input.slotLabel.toLowerCase()}.${bringing} The sheet has where to take it.`,
      }
    : {
        title: `Tomorrow: ${input.slotLabel}`,
        body: `For ${input.sheetTitle}.${bringing}`,
      };
}

/** A member's name as another member is shown it: never an email address. */
export function shownName(user: { displayName: string | null; name: string | null }): string {
  return user.displayName?.trim() || user.name?.trim() || "A member";
}

/** "Thursday 4 February", or "4 Feb" when short. A calendar day, so no time zone can move it. */
export function dayLabel(day: IsoDate, short = false): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString(
    "en-GB",
    short
      ? { timeZone: "UTC", day: "numeric", month: "short" }
      : { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" },
  );
}

/** The span a sheet covers, for a list: "4 Feb – 18 Feb", one day, or nothing. */
export function spanLabel(firstDay: IsoDate | null, lastDay: IsoDate | null): string | null {
  if (!firstDay || !lastDay) return null;
  if (firstDay === lastDay) return dayLabel(firstDay);
  return `${dayLabel(firstDay, true)} – ${dayLabel(lastDay, true)}`;
}
