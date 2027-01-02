import { describe, expect, it } from "vitest";
import { agoLabel, callAgain, callMessages, callState, firstName, placeOf, reachedSummary, reasonLine } from "./checkin-calls";

describe("what a parent is sent", () => {
  it("names the room, the child's first name, the reason and the code", () => {
    const messages = callMessages({
      church: "St Mark's",
      session: { name: "The Nest", room: "Room 2" },
      childName: "Jo Bell",
      code: "4KQ7",
      reason: "UPSET",
    });
    expect(messages.title).toBe("Please come to The Nest (Room 2)");
    expect(messages.body).toBe("Jo is upset and asking for you. Your code is 4KQ7.");
    expect(messages.sms).toBe("St Mark's: please come to The Nest (Room 2). Jo is upset and asking for you. Your code is 4KQ7.");
  });
  it("leaves out a room nobody typed", () => {
    expect(placeOf({ name: "Creche", room: null })).toBe("Creche");
  });
  it("has a line for every reason", () => {
    expect(reasonLine("COME", "Jo")).toBe("Jo needs you.");
    expect(reasonLine("CHANGING", "Jo")).toBe("Jo needs changing.");
    expect(reasonLine("UNWELL", "Jo")).toBe("Jo isn't feeling well.");
    expect(reasonLine("HURT", "Jo")).toBe("Jo has been hurt.");
  });
  it("uses the first name only", () => {
    expect(firstName("Mary Anne Bell")).toBe("Mary");
    expect(firstName("  ")).toBe("Your child");
  });
});

describe("callState", () => {
  const at = new Date();
  it("is open until something closes it", () => {
    expect(callState({ clearedAt: null, checkedOutAt: null, sessionClosedAt: null })).toBe("open");
  });
  it("is collected once the child has gone, whatever else", () => {
    expect(callState({ clearedAt: at, checkedOutAt: at, sessionClosedAt: at })).toBe("collected");
  });
  it("is closed with the room, and sorted when the desk says so", () => {
    expect(callState({ clearedAt: null, checkedOutAt: null, sessionClosedAt: at })).toBe("closed");
    expect(callState({ clearedAt: at, checkedOutAt: null, sessionClosedAt: null })).toBe("sorted");
  });
});

describe("callAgain", () => {
  const sent = new Date("2027-01-03T10:00:00Z");
  it("waits two minutes before re-sending", () => {
    expect(callAgain(sent, new Date("2027-01-03T10:00:40Z"))).toEqual({ ok: false, waitSeconds: 80 });
    expect(callAgain(sent, new Date("2027-01-03T10:02:00Z"))).toEqual({ ok: true });
  });
});

describe("reachedSummary", () => {
  it("says who was reached and how", () => {
    const summary = reachedSummary([
      { name: "Ruth Bell", notified: true, text: "sent" },
      { name: "Edith Bell", notified: true, text: "none" },
    ]);
    expect(summary).toEqual({ line: "Sent to Ruth Bell by text and notification; Edith Bell by notification.", nobody: false });
  });
  it("names who couldn't be, and why when a text failed", () => {
    expect(
      reachedSummary([
        { name: "Ruth Bell", notified: false, text: "sent" },
        { name: "Sam Bell", notified: false, text: "failed" },
      ]).line,
    ).toBe("Sent to Ruth Bell by text. Sam Bell has no way to be reached (the text didn't go).");
  });
  it("tells the desk to use the screen when nobody was reached", () => {
    const summary = reachedSummary([
      { name: "Ruth Bell", notified: false, text: "none" },
      { name: "Sam Bell", notified: false, text: "none" },
    ]);
    expect(summary.nobody).toBe(true);
    expect(summary.line).toBe("Nobody could be reached. Ruth Bell and Sam Bell have no way to be reached. Put the code on the screen.");
  });
  it("says so when the household has no grown-up at all", () => {
    expect(reachedSummary([]).nobody).toBe(true);
  });
});

describe("agoLabel", () => {
  const now = new Date("2027-01-03T10:05:00Z");
  it("rounds for somebody glancing", () => {
    expect(agoLabel(new Date("2027-01-03T10:04:30Z"), now)).toBe("just now");
    expect(agoLabel(new Date("2027-01-03T10:04:00Z"), now)).toBe("a minute ago");
    expect(agoLabel(new Date("2027-01-03T09:58:00Z"), now)).toBe("7 min ago");
  });
});
