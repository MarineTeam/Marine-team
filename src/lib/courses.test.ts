import { describe, expect, it } from "vitest";
import {
  dueReminders,
  whenLine,
  enrolProblem,
  heldSessions,
  needed,
  nextSession,
  openProblem,
  placesLeft,
  progressLine,
  reminderFor,
  seesMaterials,
  sessionsProblem,
  settingsProblem,
  suggestsFinished,
} from "./courses";

describe("sessionsProblem", () => {
  it("accepts sessions in order", () => {
    expect(
      sessionsProblem([
        { title: "Who is Jesus?", startsAt: "2027-01-12T19:30:00Z" },
        { title: "Why did he die?", startsAt: "2027-01-19T19:30:00Z" },
      ]),
    ).toBeNull();
  });
  it("names the first that's wrong", () => {
    expect(sessionsProblem([{ title: "", startsAt: "2027-01-12T19:30:00Z" }])).toEqual({ index: 0, message: "Session 1 needs a name." });
    expect(sessionsProblem([{ title: "One", startsAt: "soon" }])).toEqual({ index: 0, message: "Session 1 needs a date and time." });
    expect(
      sessionsProblem([
        { title: "One", startsAt: "2027-01-19T19:30:00Z" },
        { title: "Two", startsAt: "2027-01-12T19:30:00Z" },
      ])?.message,
    ).toBe("Session 2 is before the one above it. Put them in order.");
  });
});

describe("opening and settings", () => {
  it("needs a session before members can see it", () => {
    expect(openProblem({ title: "Alpha", sessions: 0 })).toBe("Add at least one session before opening it.");
    expect(openProblem({ title: "Alpha", sessions: 1 })).toBeNull();
  });
  it("only leads to joining the roll", () => {
    expect(settingsProblem({ attendToFinish: null, sessions: 6, joinsRollAs: "PROFESSION" })).toBeNull();
    expect(settingsProblem({ attendToFinish: null, sessions: 6, joinsRollAs: "LAPSED" })).toContain("only lead to joining");
  });
  it("won't ask for more sessions than there are", () => {
    expect(settingsProblem({ attendToFinish: 7, sessions: 6, joinsRollAs: null })).toBe("Nobody could be at 7 of 6 sessions.");
  });
});

describe("enrolProblem", () => {
  const open = { status: "OPEN" as const, capacity: 12, taken: 3, alreadyIn: false, lastSessionPassed: false };
  it("lets somebody sign up to an open course with room", () => {
    expect(enrolProblem(open)).toBeNull();
  });
  it("says why not", () => {
    expect(enrolProblem({ ...open, alreadyIn: true })?.code).toBe("already");
    expect(enrolProblem({ ...open, status: "CLOSED" })?.code).toBe("not_open");
    expect(enrolProblem({ ...open, taken: 12 })?.code).toBe("full");
    expect(enrolProblem({ ...open, lastSessionPassed: true })?.code).toBe("over");
    expect(enrolProblem({ ...open, capacity: null, taken: 400 })).toBeNull();
  });
  it("counts places", () => {
    expect(placesLeft(12, 3)).toBe(9);
    expect(placesLeft(12, 14)).toBe(0);
    expect(placesLeft(null, 3)).toBeNull();
  });
});

describe("finishing", () => {
  it("needs every session unless the course says fewer", () => {
    expect(needed(null, 6)).toBe(6);
    expect(needed(5, 6)).toBe(5);
  });
  it("suggests finished once enough have been attended", () => {
    expect(suggestsFinished({ attended: 5, held: 6, sessions: 6, attendToFinish: 5 })).toBe(true);
    expect(suggestsFinished({ attended: 4, held: 6, sessions: 6, attendToFinish: 5 })).toBe(false);
    expect(suggestsFinished({ attended: 0, held: 0, sessions: 0, attendToFinish: null })).toBe(false);
  });
  it("says where somebody stands", () => {
    expect(progressLine({ attended: 2, held: 3, sessions: 6, attendToFinish: 5 })).toBe("At 2 of 3 so far — needs 5");
    expect(progressLine({ attended: 1, held: 4, sessions: 6, attendToFinish: 5 })).toBe("At 1 of 4 so far — can't reach 5 now");
    expect(progressLine({ attended: 5, held: 5, sessions: 6, attendToFinish: 5 })).toBe("At 5 of 5 so far — enough to finish");
  });
});

describe("sessions in time", () => {
  const sessions = [
    { id: "a", startsAt: new Date("2027-01-12T19:30:00Z"), remindedAt: null },
    { id: "b", startsAt: new Date("2027-01-19T19:30:00Z"), remindedAt: null },
    { id: "c", startsAt: new Date("2027-01-26T19:30:00Z"), remindedAt: new Date() },
  ];
  it("knows what has been held and what is next", () => {
    const now = new Date("2027-01-15T12:00:00Z");
    expect(heldSessions(sessions, now).map((s) => s.id)).toEqual(["a"]);
    expect(nextSession(sessions, now)?.id).toBe("b");
    expect(nextSession(sessions, new Date("2027-02-01T00:00:00Z"))).toBeNull();
  });
  it("says when it starts, then when it next meets", () => {
    expect(whenLine(sessions, new Date("2027-01-10T12:00:00Z"))).toMatch(/^Starts Tuesday 12 January, \d\d:\d\d$/);
    expect(whenLine(sessions, new Date("2027-01-15T12:00:00Z"))).toMatch(/^Next Tuesday 19 January, \d\d:\d\d$/);
    expect(whenLine(sessions, new Date("2027-02-01T12:00:00Z"))).toBeNull();
    expect(whenLine([], new Date())).toBeNull();
  });
  it("reminds the day before, once", () => {
    expect(dueReminders(sessions, new Date("2027-01-18T16:00:00Z")).map((s) => s.id)).toEqual(["b"]);
    expect(dueReminders(sessions, new Date("2027-01-25T16:00:00Z"))).toEqual([]);
  });
  it("words a reminder", () => {
    const reminder = reminderFor({ course: "Alpha", session: "Why did Jesus die?", startsAt: new Date("2027-01-19T19:30:00Z"), location: "The hall" });
    expect(reminder.title).toBe("Alpha tomorrow");
    expect(reminder.body).toMatch(/^Why did Jesus die\?, \d\d:\d\d at The hall\.$/);
  });
});

describe("seesMaterials", () => {
  it("shows materials to the people on it and whoever runs courses", () => {
    expect(seesMaterials({ enrolled: true, runsCourses: false })).toBe(true);
    expect(seesMaterials({ enrolled: false, runsCourses: true })).toBe(true);
    expect(seesMaterials({ enrolled: false, runsCourses: false })).toBe(false);
  });
});
