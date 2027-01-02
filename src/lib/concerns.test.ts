import { describe, expect, it } from "vitest";
import {
  chaseDue,
  keepUntilProblem,
  leadChangeLine,
  leadNotice,
  mayRead,
  nextReference,
  raiseProblem,
  reporterLine,
  reviewDue,
  suggestedKeepUntil,
} from "./concerns";

describe("nextReference", () => {
  it("counts up within the year and starts again each year", () => {
    expect(nextReference(2027, [])).toBe("SC-2027-001");
    expect(nextReference(2027, ["SC-2027-001", "SC-2027-009", "SC-2026-040"])).toBe("SC-2027-010");
    expect(nextReference(2028, ["SC-2027-001"])).toBe("SC-2028-001");
  });
});

describe("mayRead", () => {
  it("only lets a lead read", () => {
    expect(mayRead({ isLead: false, access: { excluded: false }, anyRecipientStillLead: true })).toBe(false);
  });
  it("lets a lead it went to read it", () => {
    expect(mayRead({ isLead: true, access: { excluded: false }, anyRecipientStillLead: true })).toBe(true);
  });
  it("never lets a lead the reporter left off read it", () => {
    expect(mayRead({ isLead: true, access: { excluded: true }, anyRecipientStillLead: false })).toBe(false);
  });
  it("keeps it from a new lead while somebody it went to is still a lead", () => {
    expect(mayRead({ isLead: true, access: null, anyRecipientStillLead: true })).toBe(false);
  });
  it("passes it to whoever is lead now once everybody it went to has gone", () => {
    expect(mayRead({ isLead: true, access: null, anyRecipientStillLead: false })).toBe(true);
  });
});

describe("raiseProblem", () => {
  const leads = ["ruth", "sam"];
  it("accepts a concern with an account and somebody to send it to", () => {
    expect(raiseProblem({ account: "He said he was scared to go home.", recipients: ["ruth"], leads })).toBeNull();
  });
  it("says so when nobody receives concerns", () => {
    expect(raiseProblem({ account: "He said he was scared to go home.", recipients: [], leads: [] })).toContain("Nobody has been named");
  });
  it("needs an account, a recipient, and only leads", () => {
    expect(raiseProblem({ account: "worried", recipients: ["ruth"], leads })).toContain("your own words");
    expect(raiseProblem({ account: "He said he was scared to go home.", recipients: [], leads })).toContain("at least one");
    expect(raiseProblem({ account: "He said he was scared to go home.", recipients: ["nia"], leads })).toContain("doesn't receive");
  });
});

describe("keeping and review", () => {
  it("suggests long for a child, shorter for an adult, longer for a worker", () => {
    expect(suggestedKeepUntil({ about: "CHILD", aboutWorker: false, closedOn: "2027-03-01" })).toBe("2052-03-01");
    expect(suggestedKeepUntil({ about: "UNSURE", aboutWorker: false, closedOn: "2027-03-01" })).toBe("2052-03-01");
    expect(suggestedKeepUntil({ about: "ADULT", aboutWorker: false, closedOn: "2027-03-01" })).toBe("2033-03-01");
    expect(suggestedKeepUntil({ about: "ADULT", aboutWorker: true, closedOn: "2027-03-01" })).toBe("2037-03-01");
    expect(suggestedKeepUntil({ about: "ADULT", aboutWorker: false, closedOn: "2028-02-29" })).toBe("2034-02-28");
  });
  it("won't take a review date in the past", () => {
    expect(keepUntilProblem("2027-01-01", "2027-01-02")).toContain("past");
    expect(keepUntilProblem("2027-01-02", "2027-01-02")).toBeNull();
  });
  it("brings a closed concern up on its date", () => {
    expect(reviewDue({ status: "CLOSED", keepUntil: "2027-01-02" }, "2027-01-02")).toBe(true);
    expect(reviewDue({ status: "CLOSED", keepUntil: "2027-01-03" }, "2027-01-02")).toBe(false);
    expect(reviewDue({ status: "OPEN", keepUntil: "2020-01-01" }, "2027-01-02")).toBe(false);
  });
});

describe("chaseDue", () => {
  const now = new Date("2027-01-02T12:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);
  const row = (over: Partial<{ status: "OPEN" | "CLOSED"; acknowledgedAt: Date | null; createdAt: Date; lastChasedAt: Date | null }>) => ({
    status: "OPEN" as const,
    acknowledgedAt: null,
    createdAt: hoursAgo(13),
    lastChasedAt: null,
    ...over,
  });
  it("chases a concern nobody has opened after twelve hours", () => {
    expect(chaseDue([row({})], now)).toHaveLength(1);
    expect(chaseDue([row({ createdAt: hoursAgo(11) })], now)).toHaveLength(0);
  });
  it("not once it has been read, or closed, or chased recently", () => {
    expect(chaseDue([row({ acknowledgedAt: hoursAgo(1) })], now)).toHaveLength(0);
    expect(chaseDue([row({ status: "CLOSED" })], now)).toHaveLength(0);
    expect(chaseDue([row({ createdAt: hoursAgo(40), lastChasedAt: hoursAgo(5) })], now)).toHaveLength(0);
    expect(chaseDue([row({ createdAt: hoursAgo(40), lastChasedAt: hoursAgo(21) })], now)).toHaveLength(1);
  });
});

describe("wording", () => {
  it("tells the reporter whether it has been read, and nothing else", () => {
    expect(reporterLine(null)).toBe("Sent. It hasn't been opened yet.");
    expect(reporterLine(new Date())).toBe("A safeguarding lead has read this.");
  });
  it("puts nothing identifying on a lock screen", () => {
    expect(leadNotice({ immediateDanger: false })).toEqual({ title: "A safeguarding concern has been raised", body: "Open it in the app." });
    expect(leadNotice({ immediateDanger: true }).title).toBe("Urgent: a safeguarding concern");
  });
  it("tells every lead who changed the leads", () => {
    expect(leadChangeLine({ name: "Ruth Bell", change: "added", by: "Admin" })).toBe("Ruth Bell can now read safeguarding concerns. Added by Admin.");
  });
});
