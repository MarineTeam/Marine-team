import { describe, expect, it } from "vitest";
import { autoTicks, checkLabel, funnel, progressOf, satisfied, shareLine, stallOf, stallPrompt, type Step } from "./next-steps";

const step = (id: string, check: Step["check"], extra: Partial<Step> = {}): Step => ({
  id,
  title: id,
  check,
  eventId: null,
  nudgeAfterDays: null,
  ...extra,
});

const nothing = { hasAccount: false, inGroup: false, serving: false, member: false, events: new Set<string>() };

describe("satisfied", () => {
  it("ticks each kind of step from the matching record", () => {
    expect(satisfied(step("a", "ACCOUNT"), { ...nothing, hasAccount: true })).toBe(true);
    expect(satisfied(step("g", "GROUP"), { ...nothing, inGroup: true })).toBe(true);
    expect(satisfied(step("s", "SERVING"), { ...nothing, serving: true })).toBe(true);
    expect(satisfied(step("m", "MEMBER"), { ...nothing, member: true })).toBe(true);
    expect(satisfied(step("g", "GROUP"), nothing)).toBe(false);
  });

  it("matches a named event, or any event when none is named", () => {
    const lunch = step("lunch", "EVENT", { eventId: "ev-lunch" });
    expect(satisfied(lunch, { ...nothing, events: new Set(["ev-quiz"]) })).toBe(false);
    expect(satisfied(lunch, { ...nothing, events: new Set(["ev-lunch"]) })).toBe(true);
    expect(satisfied(step("any", "EVENT"), { ...nothing, events: new Set(["ev-quiz"]) })).toBe(true);
  });

  it("never ticks a step kept for a person to tick", () => {
    expect(satisfied(step("coffee", "MANUAL"), { ...nothing, hasAccount: true, inGroup: true, serving: true, member: true })).toBe(false);
  });
});

describe("autoTicks", () => {
  it("adds only what isn't ticked already", () => {
    const steps = [step("a", "ACCOUNT"), step("g", "GROUP"), step("m", "MEMBER")];
    expect(autoTicks(steps, { ...nothing, hasAccount: true, inGroup: true }, new Set(["a"]))).toEqual(["g"]);
  });
});

describe("progressOf", () => {
  const steps = [step("lunch", "MANUAL"), step("group", "GROUP"), step("serve", "SERVING")];
  it("puts somebody at the first step not done, whatever is done after it", () => {
    const progress = progressOf(steps, new Set(["group"]));
    expect(progress.current?.id).toBe("lunch");
    expect(progress.doneCount).toBe(1);
    expect(progress.finished).toBe(false);
  });

  it("finishes when every step is done, and never on an empty path", () => {
    expect(progressOf(steps, new Set(["lunch", "group", "serve"])).finished).toBe(true);
    expect(progressOf([], new Set()).finished).toBe(false);
  });
});

describe("stallOf", () => {
  const steps = [step("lunch", "MANUAL", { nudgeAfterDays: 14 }), step("group", "GROUP", { nudgeAfterDays: 30 }), step("member", "MEMBER")];

  it("counts from the day they started when they've done nothing", () => {
    expect(stallOf({ steps, done: [], startedOn: "2027-01-01", today: "2027-01-14", stopped: false })).toBeNull();
    expect(stallOf({ steps, done: [], startedOn: "2027-01-01", today: "2027-01-15", stopped: false })).toMatchObject({
      step: { id: "lunch" },
      days: 14,
      since: "2027-01-01",
    });
  });

  it("counts from their last step, not from the start", () => {
    const done = [{ stepId: "lunch", doneOn: "2027-02-01" }];
    expect(stallOf({ steps, done, startedOn: "2027-01-01", today: "2027-03-02", stopped: false })).toBeNull();
    expect(stallOf({ steps, done, startedOn: "2027-01-01", today: "2027-03-03", stopped: false })?.step.id).toBe("group");
  });

  it("leaves alone a step with no limit, somebody finished and somebody stopped", () => {
    const upToMember = [{ stepId: "lunch", doneOn: "2027-01-02" }, { stepId: "group", doneOn: "2027-01-03" }];
    expect(stallOf({ steps, done: upToMember, startedOn: "2027-01-01", today: "2028-01-01", stopped: false })).toBeNull();
    expect(stallOf({ steps, done: [], startedOn: "2027-01-01", today: "2028-01-01", stopped: true })).toBeNull();
  });

  it("raises one card per newcomer per step, saying where they are", () => {
    const stall = stallOf({ steps, done: [], startedOn: "2027-01-01", today: "2027-01-20", stopped: false })!;
    expect(stallPrompt("nc1", "Ruth Bell", stall)).toEqual({
      sourceRef: "nc1:lunch",
      title: 'Ruth Bell hasn\'t got past "lunch" yet',
      note: "19 days since their last step.",
    });
  });
});

describe("funnel", () => {
  it("counts everybody who started, stopped people included", () => {
    const steps = [{ id: "lunch", title: "Lunch" }, { id: "group", title: "A group" }];
    const result = funnel(steps, [
      { done: new Set(["lunch", "group"]), stopped: false, finished: true },
      { done: new Set(["lunch"]), stopped: true, finished: false },
      { done: new Set(), stopped: false, finished: false },
      { done: new Set(["group"]), stopped: false, finished: false },
    ]);
    expect(result).toMatchObject({ started: 4, finished: 1, stopped: 1 });
    expect(result.rows.map((row) => row.reached)).toEqual([2, 2]);
    expect(shareLine(result.rows[0].reached, result.started)).toBe("2 of 4 (50%)");
    expect(shareLine(0, 0)).toBe("—");
  });
});

describe("checkLabel", () => {
  it("says how each step ticks", () => {
    expect(checkLabel("EVENT", "Newcomers' lunch")).toBe("Ticks when they sign up for Newcomers' lunch");
    expect(checkLabel("EVENT")).toBe("Ticks when they sign up for any event");
    expect(checkLabel("MANUAL")).toBe("Ticked by hand");
  });
});
