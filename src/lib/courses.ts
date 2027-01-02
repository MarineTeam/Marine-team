/**
 * The rules for courses. No database here — see courses-query.ts.
 *
 * Three things this is careful about:
 *
 *   1. **Finishing is a leader's call.** Attendance suggests who has finished;
 *      a leader marks it. Somebody who missed a week and caught up has
 *      finished, and somebody who came every week and asked not to be counted
 *      hasn't.
 *   2. **The roll is never written by a course.** A course can say what
 *      finishing it leads to — a profession of faith, say — and then whoever
 *      keeps the roll adds people one at a time, through the same check as any
 *      other joining. Passing a class is not a church deciding somebody is a
 *      member.
 *   3. **Materials are for the people on it.** Handouts for a marriage course
 *      or a confirmation class are not for the open internet.
 */

import type { MembershipChange } from "@prisma/client";

export type CourseStatus = "DRAFT" | "OPEN" | "CLOSED" | "FINISHED";

export const MAX_SESSIONS = 40;

/** Joining kinds a course can lead to. Leaving the roll is never a course's business. */
export const ROLL_JOINING: readonly MembershipChange[] = ["BAPTISM", "PROFESSION", "TRANSFER_IN", "RESTORED"];

export type SessionInput = { title: string; startsAt: string; location?: string | null; materials?: string | null };

/** Why a list of sessions can't be saved, naming the first that's wrong, or null. */
export function sessionsProblem(sessions: readonly SessionInput[]): { index: number; message: string } | null {
  if (sessions.length > MAX_SESSIONS) return { index: MAX_SESSIONS, message: `A course can have at most ${MAX_SESSIONS} sessions.` };
  let previous: number | null = null;
  for (const [index, session] of sessions.entries()) {
    if (!session.title.trim()) return { index, message: `Session ${index + 1} needs a name.` };
    const at = Date.parse(session.startsAt);
    if (Number.isNaN(at)) return { index, message: `Session ${index + 1} needs a date and time.` };
    if (previous !== null && at < previous) return { index, message: `Session ${index + 1} is before the one above it. Put them in order.` };
    previous = at;
  }
  return null;
}

/** Why a course can't be opened to members now, or null. */
export function openProblem(course: { title: string; sessions: number }): string | null {
  if (!course.title.trim()) return "Give it a name first.";
  if (course.sessions === 0) return "Add at least one session before opening it.";
  return null;
}

/** Whether the course's settings make sense together. */
export function settingsProblem(input: { attendToFinish: number | null; sessions: number; joinsRollAs: MembershipChange | null }): string | null {
  if (input.joinsRollAs && !ROLL_JOINING.includes(input.joinsRollAs)) return "A course can only lead to joining the roll, not leaving it.";
  if (input.attendToFinish !== null && input.sessions > 0 && input.attendToFinish > input.sessions) {
    return `Nobody could be at ${input.attendToFinish} of ${input.sessions} sessions.`;
  }
  return null;
}

export type EnrolRefusal = "not_open" | "full" | "already" | "over";

/** Whether somebody can sign up now, and why not. */
export function enrolProblem(input: {
  status: CourseStatus;
  capacity: number | null;
  taken: number;
  alreadyIn: boolean;
  lastSessionPassed: boolean;
}): { code: EnrolRefusal; message: string } | null {
  if (input.alreadyIn) return { code: "already", message: "You're already on this course." };
  if (input.status !== "OPEN") return { code: "not_open", message: "Sign-up for this course is closed." };
  if (input.lastSessionPassed) return { code: "over", message: "This course has finished." };
  if (input.capacity !== null && input.taken >= input.capacity) return { code: "full", message: "This course is full." };
  return null;
}

export function placesLeft(capacity: number | null, taken: number): number | null {
  return capacity === null ? null : Math.max(0, capacity - taken);
}

/** Sessions somebody needs to have been at to be suggested as finished. */
export function needed(attendToFinish: number | null, sessions: number): number {
  return attendToFinish ?? sessions;
}

/** Whether attendance suggests somebody has finished. Only once the sessions that count have happened. */
export function suggestsFinished(input: { attended: number; held: number; sessions: number; attendToFinish: number | null }): boolean {
  const need = needed(input.attendToFinish, input.sessions);
  return need > 0 && input.attended >= need;
}

/** "3 of 6", and whether they could still get there. */
export function progressLine(input: { attended: number; held: number; sessions: number; attendToFinish: number | null }): string {
  const need = needed(input.attendToFinish, input.sessions);
  const remaining = input.sessions - input.held;
  const base = `At ${input.attended} of ${input.held} so far`;
  if (input.attended >= need) return `${base} — enough to finish`;
  if (input.attended + remaining < need) return `${base} — can't reach ${need} now`;
  return `${base} — needs ${need}`;
}

/** The next session that hasn't started, or null. */
export function nextSession<T extends { startsAt: Date }>(sessions: readonly T[], now: Date): T | null {
  return sessions.find((session) => session.startsAt.getTime() > now.getTime()) ?? null;
}

/**
 * The one line a list needs about when: when it starts, or once it has, when
 * it next meets. Null once every session has happened.
 */
export function whenLine(sessions: readonly { startsAt: Date }[], now: Date): string | null {
  const first = sessions[0];
  if (!first) return null;
  if (first.startsAt.getTime() > now.getTime()) return `Starts ${sessionWhen(first.startsAt)}`;
  const next = nextSession(sessions, now);
  return next ? `Next ${sessionWhen(next.startsAt)}` : null;
}

/** Sessions whose start has passed — the ones a register can be taken for. */
export function heldSessions<T extends { startsAt: Date }>(sessions: readonly T[], now: Date): T[] {
  return sessions.filter((session) => session.startsAt.getTime() <= now.getTime());
}

/** Who sees a session's materials: the people on the course and whoever runs courses. */
export function seesMaterials(input: { enrolled: boolean; runsCourses: boolean }): boolean {
  return input.enrolled || input.runsCourses;
}

/** Sessions starting tomorrow (in the server's calendar), not yet reminded. */
export function dueReminders<T extends { startsAt: Date; remindedAt: Date | null }>(sessions: readonly T[], now: Date): T[] {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const key = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  return sessions.filter((session) => !session.remindedAt && key(session.startsAt) === key(tomorrow));
}

/** How a session's time reads: "Tuesday 12 January, 19:30". */
export function sessionWhen(startsAt: Date): string {
  const day = startsAt.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const time = startsAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return `${day}, ${time}`;
}

export function reminderFor(input: { course: string; session: string; startsAt: Date; location: string | null }): { title: string; body: string } {
  const time = input.startsAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return {
    title: `${input.course} tomorrow`,
    body: `${input.session}, ${time}${input.location ? ` at ${input.location}` : ""}.`,
  };
}

export const STATUS_LABELS: Record<CourseStatus, string> = {
  DRAFT: "Draft",
  OPEN: "Open for sign-up",
  CLOSED: "Sign-up closed",
  FINISHED: "Finished",
};
