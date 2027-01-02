import { describe, expect, it } from "vitest";
import {
  addIsoMonths,
  caseProblem,
  communionDue,
  dueLine,
  dueMilestones,
  everyLabel,
  milestoneNotice,
  milestones,
  nextVisitDue,
  visitNotice,
  visitState,
  whoseTurn,
} from "@/lib/pastoral";

describe("nextVisitDue", () => {
  it("is the day care started until somebody visits", () => {
    expect(nextVisitDue({ startedOn: "2027-01-02", lastVisitOn: null, everyDays: 14 })).toBe("2027-01-02");
  });
  it("is an interval after the last visit", () => {
    expect(nextVisitDue({ startedOn: "2027-01-02", lastVisitOn: "2027-01-05", everyDays: 14 })).toBe("2027-01-19");
  });
});

describe("visitState", () => {
  it("is overdue once the day has passed, due on the day, soon within three days", () => {
    expect(visitState("2027-01-01", "2027-01-02")).toBe("overdue");
    expect(visitState("2027-01-02", "2027-01-02")).toBe("due");
    expect(visitState("2027-01-05", "2027-01-02")).toBe("soon");
    expect(visitState("2027-01-06", "2027-01-02")).toBe("later");
  });
});

describe("whoseTurn", () => {
  it("goes to the next on the rota after the last visitor, round to the start", () => {
    expect(whoseTurn(["a", "b", "c"], "a")).toBe("b");
    expect(whoseTurn(["a", "b", "c"], "c")).toBe("a");
  });
  it("starts at the top when nobody has visited, or the last visitor isn't on the rota", () => {
    expect(whoseTurn(["a", "b"], null)).toBe("a");
    expect(whoseTurn(["a", "b"], "minister")).toBe("a");
  });
  it("is nobody's with nobody on the rota", () => {
    expect(whoseTurn([], "a")).toBeNull();
  });
});

describe("communionDue", () => {
  it("is null for somebody who doesn't receive it at home", () => {
    expect(communionDue({ everyDays: null, lastCommunionOn: null, startedOn: "2027-01-02" })).toBeNull();
  });
  it("counts from the last time it was brought, or from the start", () => {
    expect(communionDue({ everyDays: 28, lastCommunionOn: null, startedOn: "2027-01-02" })).toBe("2027-01-02");
    expect(communionDue({ everyDays: 28, lastCommunionOn: "2027-01-03", startedOn: "2027-01-02" })).toBe("2027-01-31");
  });
});

describe("milestones after a death", () => {
  it("are a month, six months and a year on", () => {
    expect(milestones("2027-01-15").map((m) => [m.key, m.on, m.label])).toEqual([
      ["month", "2027-02-15", "A month"],
      ["six-months", "2027-07-15", "Six months"],
      ["year", "2028-01-15", "A year"],
    ]);
  });
  it("land on the last day of a shorter month", () => {
    expect(addIsoMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addIsoMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addIsoMonths("2028-02-29", 12)).toBe("2029-02-28");
  });
  it("are due on the day, and a few days late, but only once", () => {
    expect(dueMilestones({ bereavementOn: "2027-01-15", sent: [], today: "2027-02-14" })).toEqual([]);
    expect(dueMilestones({ bereavementOn: "2027-01-15", sent: [], today: "2027-02-15" })).toEqual(["month"]);
    expect(dueMilestones({ bereavementOn: "2027-01-15", sent: [], today: "2027-02-20" })).toEqual(["month"]);
    expect(dueMilestones({ bereavementOn: "2027-01-15", sent: ["month"], today: "2027-02-16" })).toEqual([]);
  });
  it("don't all fire when the date is typed in months afterwards", () => {
    expect(dueMilestones({ bereavementOn: "2027-01-15", sent: [], today: "2027-07-16" })).toEqual(["six-months"]);
    expect(dueMilestones({ bereavementOn: "2026-01-15", sent: [], today: "2027-01-02" })).toEqual([]);
  });
  it("say nothing on a lock screen beyond the name and that it's been a while", () => {
    expect(milestoneNotice("year", "Margaret Hill")).toEqual({
      title: "Margaret Hill",
      body: "It's a year since the bereavement. A call or a visit would be welcome.",
    });
  });
});

describe("visitNotice", () => {
  it("tells whoever's turn it is, and mentions communion when it's due too", () => {
    expect(visitNotice({ name: "Edith", turn: "yours", communion: true })).toEqual({
      title: "Visit due: Edith",
      body: "It's your turn to visit. Home communion is due too.",
    });
    expect(visitNotice({ name: "Edith", turn: "nobody", communion: false }).body).toBe("Nobody is on the rota to visit.");
  });
});

describe("caseProblem", () => {
  const ok = { situation: "HOSPITAL" as const, startedOn: "2027-01-02", bereavementOn: null, visitEveryDays: 7, communionEveryDays: null, today: "2027-01-02" };
  it("accepts a sensible case", () => {
    expect(caseProblem(ok)).toBeNull();
  });
  it("needs the date of a death for the bereaved, not in the future", () => {
    expect(caseProblem({ ...ok, situation: "BEREAVED" })).toMatch(/date of the death/);
    expect(caseProblem({ ...ok, situation: "BEREAVED", bereavementOn: "2027-01-03" })).toMatch(/future/);
    expect(caseProblem({ ...ok, situation: "BEREAVED", bereavementOn: "2026-12-20" })).toBeNull();
  });
  it("refuses a start in the future and silly intervals", () => {
    expect(caseProblem({ ...ok, startedOn: "2027-01-03" })).toMatch(/future/);
    expect(caseProblem({ ...ok, visitEveryDays: 0 })).toMatch(/every day/);
    expect(caseProblem({ ...ok, visitEveryDays: 91 })).toMatch(/90 days/);
    expect(caseProblem({ ...ok, communionEveryDays: 3 })).toMatch(/communion/);
  });
});

describe("everyLabel", () => {
  it("names the usual intervals and counts the rest", () => {
    expect(everyLabel(14)).toBe("Every fortnight");
    expect(everyLabel(10)).toBe("Every 10 days");
  });
});

describe("dueLine", () => {
  it("says when the next visit is, or how long it's been due", () => {
    expect(dueLine("2027-01-02", "2027-01-02")).toBe("Visit due today");
    expect(dueLine("2027-01-03", "2027-01-02")).toBe("Next visit tomorrow");
    expect(dueLine("2027-01-08", "2027-01-02")).toBe("Next visit Friday");
    expect(dueLine("2027-01-20", "2027-01-02")).toBe("Next visit Jan 20");
    expect(dueLine("2027-01-01", "2027-01-02")).toBe("Visit was due yesterday");
    expect(dueLine("2026-12-20", "2027-01-02")).toBe("Visit was due Dec 20 2026");
    expect(dueLine("2027-01-02", "2027-01-02", "communion")).toBe("Communion due today");
  });
});
