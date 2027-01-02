import type { NextStepCheck } from "@prisma/client";
import { compareIsoDates, isoDayDifference, type IsoDate } from "@/lib/dates";

/**
 * Next steps for newcomers — the rules, with no database in them.
 *
 * A church walks newcomers along one path: come to a newcomers' lunch, join a
 * small group, start serving, become a member. Most of those the app already
 * knows about, so most steps tick themselves. Three things to keep in mind:
 *
 *   1. **A step reached stays reached.** Somebody who joined a group and left
 *      it did join a group; the app ticks, it never unticks. Only a person
 *      can take a tick away.
 *   2. **Steps can happen in any order.** People join a group before the
 *      lunch all the time. Where somebody *is* is the first step not yet
 *      done, whatever is ticked after it.
 *   3. **Stalling is measured from the last time they moved.** Not from when
 *      they started: somebody who has done three steps in a month and paused
 *      at the fourth isn't stuck for the months before it.
 */

export type Step = {
  id: string;
  title: string;
  check: NextStepCheck;
  eventId: string | null;
  nudgeAfterDays: number | null;
};

/** What the app knows about somebody, from the records it already keeps. */
export type Evidence = {
  hasAccount: boolean;
  inGroup: boolean;
  serving: boolean;
  member: boolean;
  /** Events they've signed up for (and not cancelled). */
  events: ReadonlySet<string>;
};

export const MAX_STEPS = 20;

/** Whether the records show a step done. A MANUAL step never ticks itself. */
export function satisfied(step: Step, evidence: Evidence): boolean {
  switch (step.check) {
    case "MANUAL":
      return false;
    case "ACCOUNT":
      return evidence.hasAccount;
    case "EVENT":
      return step.eventId ? evidence.events.has(step.eventId) : evidence.events.size > 0;
    case "GROUP":
      return evidence.inGroup;
    case "SERVING":
      return evidence.serving;
    case "MEMBER":
      return evidence.member;
  }
}

/** The steps to tick now: satisfied by the records and not ticked already. */
export function autoTicks(steps: readonly Step[], evidence: Evidence, done: ReadonlySet<string>): string[] {
  return steps.filter((step) => !done.has(step.id) && satisfied(step, evidence)).map((step) => step.id);
}

/** Where somebody is: the first step not done, and how many are. */
export function progressOf<S extends Step>(steps: readonly S[], done: ReadonlySet<string>) {
  const current = steps.find((step) => !done.has(step.id)) ?? null;
  return {
    current,
    doneCount: steps.filter((step) => done.has(step.id)).length,
    total: steps.length,
    finished: steps.length > 0 && current === null,
  };
}

export type Stall<S extends Step = Step> = { step: S; days: number; since: IsoDate };

/**
 * Whether somebody has sat on a step longer than it allows, counted from the
 * last step they did (or the day they started). Nobody who has finished or
 * stopped is stalled, and neither is somebody on a step with no limit.
 */
export function stallOf<S extends Step>(input: {
  steps: readonly S[];
  done: readonly { stepId: string; doneOn: IsoDate }[];
  startedOn: IsoDate;
  today: IsoDate;
  stopped: boolean;
}): Stall<S> | null {
  if (input.stopped) return null;
  const { current } = progressOf(input.steps, new Set(input.done.map((row) => row.stepId)));
  if (!current || current.nudgeAfterDays === null) return null;
  const since = input.done.reduce(
    (latest, row) => (compareIsoDates(row.doneOn, latest) > 0 ? row.doneOn : latest),
    input.startedOn,
  );
  const days = isoDayDifference(since, input.today);
  return days >= current.nudgeAfterDays ? { step: current, days, since } : null;
}

/**
 * The follow-up a stall raises. Keyed on the newcomer *and* the step, so
 * moving on and then stalling at the next step raises a new card, while
 * sitting on the same one raises exactly one — and once dismissed, it stays
 * dismissed.
 */
export function stallPrompt(newcomerId: string, name: string, stall: Stall) {
  return {
    sourceRef: `${newcomerId}:${stall.step.id}`,
    title: `${name} hasn't got past "${stall.step.title}" yet`,
    note: `${stall.days} days since their last step.`,
  };
}

export type FunnelRow = { stepId: string; title: string; reached: number; share: number };

/**
 * How many of the people who started reached each step, in the path's order.
 * Everybody who started counts — including those who stopped — because a
 * funnel that forgets the people who drifted away flatters the path.
 */
export function funnel(
  steps: readonly Pick<Step, "id" | "title">[],
  newcomers: readonly { done: ReadonlySet<string>; stopped: boolean; finished: boolean }[],
) {
  const started = newcomers.length;
  const rows: FunnelRow[] = steps.map((step) => {
    const reached = newcomers.filter((newcomer) => newcomer.done.has(step.id)).length;
    return { stepId: step.id, title: step.title, reached, share: started === 0 ? 0 : reached / started };
  });
  return {
    started,
    finished: newcomers.filter((newcomer) => newcomer.finished).length,
    stopped: newcomers.filter((newcomer) => newcomer.stopped).length,
    rows,
  };
}

/** How a step is ticked, as the editor says it. */
export function checkLabel(check: NextStepCheck, eventTitle: string | null = null): string {
  switch (check) {
    case "MANUAL":
      return "Ticked by hand";
    case "ACCOUNT":
      return "Ticks when they make an account";
    case "EVENT":
      return eventTitle ? `Ticks when they sign up for ${eventTitle}` : "Ticks when they sign up for any event";
    case "GROUP":
      return "Ticks when they join a small group";
    case "SERVING":
      return "Ticks when they're on a rota";
    case "MEMBER":
      return "Ticks when they're on the membership roll";
  }
}

/** A share as people say it: "3 of 8 (38%)". */
export function shareLine(reached: number, started: number): string {
  if (started === 0) return "—";
  return `${reached} of ${started} (${Math.round((reached / started) * 100)}%)`;
}
