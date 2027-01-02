import { describe, expect, it } from "vitest";
import {
  buildSessions,
  busySpans,
  depositProblem,
  durationLabel,
  hireReceipts,
  invoiceProblem,
  invoiceReference,
  isTimeZone,
  keyOverdue,
  moveProblem,
  quote,
  rateFor,
  sessionProblem,
  weekStart,
} from "@/lib/hire";

const at = (iso: string) => new Date(iso);

describe("asking for a time", () => {
  const ask = { date: "2027-03-02", start: "19:00", end: "21:00", weeks: 1 };
  it("takes a sensible one", () => {
    expect(sessionProblem(ask, "2027-03-01")).toBeNull();
    expect(sessionProblem(ask, "2027-03-02")).toBeNull();
  });
  it("refuses the past, backwards times, marathons and silly repeats", () => {
    expect(sessionProblem(ask, "2027-03-03")).toBe("That date has gone.");
    expect(sessionProblem({ ...ask, end: "18:00" }, "2027-03-01")).toMatch(/after the start/);
    expect(sessionProblem({ ...ask, end: "19:00" }, "2027-03-01")).toMatch(/after the start/);
    expect(sessionProblem({ ...ask, start: "08:00", end: "20:30" }, "2027-03-01")).toMatch(/twelve hours/);
    expect(sessionProblem({ ...ask, weeks: 0 }, "2027-03-01")).toMatch(/between 1 and 52/);
    expect(sessionProblem({ ...ask, weeks: 53 }, "2027-03-01")).toMatch(/between 1 and 52/);
    expect(sessionProblem({ ...ask, start: "7pm" }, "2027-03-01")).toMatch(/start and a finish/);
    expect(sessionProblem({ ...ask, date: "soon" }, "2027-03-01")).toBe("Choose a date.");
  });
});

describe("weekly sessions", () => {
  it("keep the wall-clock time across the clocks going forward", () => {
    const sessions = buildSessions({ date: "2027-03-23", start: "19:00", end: "21:00", weeks: 2 }, "Europe/London");
    // 23 March is GMT; 30 March is BST, an hour ahead.
    expect(sessions.map((s) => s.startsAt.toISOString())).toEqual(["2027-03-23T19:00:00.000Z", "2027-03-30T18:00:00.000Z"]);
    expect(sessions.map((s) => s.endsAt.toISOString())).toEqual(["2027-03-23T21:00:00.000Z", "2027-03-30T20:00:00.000Z"]);
  });
  it("knows a real zone from a made-up one", () => {
    expect(isTimeZone("Europe/London")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
  });
});

describe("the price", () => {
  const two = { startsAt: at("2027-03-02T19:00:00Z"), endsAt: at("2027-03-02T21:00:00Z") };
  const ninety = { startsAt: at("2027-03-09T19:00:00Z"), endsAt: at("2027-03-09T20:30:00Z") };
  it("is the rate times the time, rounded once at the end", () => {
    expect(quote([two], 1500)).toBe(3000);
    expect(quote([two, ninety], 1500)).toBe(5250);
    // 20 minutes at £10.01 an hour: 333.67p, rounded once.
    expect(quote([{ startsAt: at("2027-03-02T19:00:00Z"), endsAt: at("2027-03-02T19:20:00Z") }], 1001)).toBe(334);
  });
  it("uses the community rate for community groups", () => {
    expect(rateFor({ hourlyRate: 2000, communityRate: 1200 }, true)).toBe(1200);
    expect(rateFor({ hourlyRate: 2000, communityRate: 1200 }, false)).toBe(2000);
  });
  it("says how long in words", () => {
    expect(durationLabel(180)).toBe("3 hours");
    expect(durationLabel(90)).toBe("1 hour 30 minutes");
    expect(durationLabel(45)).toBe("45 minutes");
    expect(durationLabel(61)).toBe("1 hour 1 minute");
  });
  it("numbers invoices", () => {
    expect(invoiceReference(42)).toBe("HIRE-0042");
    expect(invoiceReference(12345)).toBe("HIRE-12345");
  });
});

describe("moving a hire on", () => {
  const base = { rate: 1500, sessions: 2, invoiced: false };
  it("confirms only with a rate and dates", () => {
    expect(moveProblem({ ...base, from: "ENQUIRY", to: "CONFIRMED" })).toBeNull();
    expect(moveProblem({ ...base, rate: null, from: "ENQUIRY", to: "CONFIRMED" })).toBe("Set the rate first.");
    expect(moveProblem({ ...base, sessions: 0, from: "ENQUIRY", to: "CONFIRMED" })).toBe("There are no dates to confirm.");
  });
  it("cancels a confirmed one, declines an enquiry, and reopens either", () => {
    expect(moveProblem({ ...base, from: "CONFIRMED", to: "CANCELLED" })).toBeNull();
    expect(moveProblem({ ...base, from: "ENQUIRY", to: "DECLINED" })).toBeNull();
    expect(moveProblem({ ...base, from: "DECLINED", to: "ENQUIRY" })).toBeNull();
    expect(moveProblem({ ...base, from: "CONFIRMED", to: "DECLINED" })).toMatch(/can't be marked declined/);
  });
  it("doesn't reopen an invoiced hire", () => {
    expect(moveProblem({ ...base, invoiced: true, from: "CANCELLED", to: "ENQUIRY" })).toMatch(/invoiced/);
  });
  it("invoices a confirmed hire once", () => {
    expect(invoiceProblem({ status: "CONFIRMED", rate: 1500, invoiced: false, sessions: 1 })).toBeNull();
    expect(invoiceProblem({ status: "ENQUIRY", rate: 1500, invoiced: false, sessions: 1 })).toBe("Confirm the hire first.");
    expect(invoiceProblem({ status: "CONFIRMED", rate: 1500, invoiced: true, sessions: 1 })).toBe("It's already been invoiced.");
  });
});

describe("the deposit", () => {
  const base = { amount: 5000, on: "2027-03-01", paidOn: null, note: null, today: "2027-03-05" } as const;
  it("is taken, then returned or kept", () => {
    expect(depositProblem({ ...base, from: "NONE", to: "HELD" })).toBeNull();
    expect(depositProblem({ ...base, from: "HELD", to: "RETURNED", paidOn: "2027-03-01" })).toBeNull();
    expect(depositProblem({ ...base, from: "HELD", to: "KEPT", paidOn: "2027-03-01", note: "Broken chairs" })).toBeNull();
  });
  it("needs an amount, a date that has come, and a reason to keep it", () => {
    expect(depositProblem({ ...base, amount: 0, from: "NONE", to: "HELD" })).toBe("Set the deposit first.");
    expect(depositProblem({ ...base, on: null, from: "NONE", to: "HELD" })).toBe("Give the date.");
    expect(depositProblem({ ...base, on: "2027-03-09", from: "NONE", to: "HELD" })).toBe("That date hasn't come yet.");
    expect(depositProblem({ ...base, from: "HELD", to: "KEPT", paidOn: "2027-03-01" })).toBe("Say why it's being kept.");
    expect(depositProblem({ ...base, on: "2027-02-20", from: "HELD", to: "RETURNED", paidOn: "2027-03-01" })).toMatch(/before it was taken/);
  });
  it("can be stepped back to put a mistake right, but not skipped", () => {
    expect(depositProblem({ ...base, from: "KEPT", to: "HELD" })).toBeNull();
    expect(depositProblem({ ...base, from: "NONE", to: "KEPT" })).toMatch(/can't be marked kept/);
  });
});

describe("into the accounts", () => {
  it("takes paid invoices and kept deposits, never held or returned ones", () => {
    const receipts = hireReceipts([
      { fundId: null, invoiceAmount: 6000, paidOn: at("2027-03-10"), deposit: 5000, depositState: "RETURNED", depositSettledOn: at("2027-03-11") },
      { fundId: "fabric", invoiceAmount: 3000, paidOn: null, deposit: 5000, depositState: "KEPT", depositSettledOn: at("2027-03-12") },
      { fundId: null, invoiceAmount: 3000, paidOn: null, deposit: 5000, depositState: "HELD", depositSettledOn: null },
    ]);
    expect(receipts).toEqual([
      { fundId: null, amount: 6000, receivedOn: "2027-03-10", line: "Hall hire" },
      { fundId: "fabric", amount: 5000, receivedOn: "2027-03-12", line: "Hall hire" },
    ]);
  });
});

describe("the public availability", () => {
  it("merges, clips, and names nobody", () => {
    const from = at("2027-03-01T00:00:00Z");
    const to = at("2027-03-08T00:00:00Z");
    const spans = busySpans(
      [
        { startsAt: at("2027-03-02T18:00:00Z"), endsAt: at("2027-03-02T20:00:00Z") },
        { startsAt: at("2027-03-02T19:30:00Z"), endsAt: at("2027-03-02T21:00:00Z") },
        { startsAt: at("2027-02-28T22:00:00Z"), endsAt: at("2027-03-01T02:00:00Z") },
        { startsAt: at("2027-03-09T10:00:00Z"), endsAt: at("2027-03-09T11:00:00Z") },
      ],
      from,
      to,
    );
    expect(spans).toEqual([
      { startsAt: "2027-03-01T00:00:00.000Z", endsAt: "2027-03-01T02:00:00.000Z" },
      { startsAt: "2027-03-02T18:00:00.000Z", endsAt: "2027-03-02T21:00:00.000Z" },
    ]);
    expect(Object.keys(spans[0])).toEqual(["startsAt", "endsAt"]);
  });
  it("starts a week on Monday", () => {
    expect(weekStart("2027-03-03")).toBe("2027-03-01");
    expect(weekStart("2027-03-01")).toBe("2027-03-01");
    expect(weekStart("2027-03-07")).toBe("2027-03-01");
  });
});

describe("keys", () => {
  const now = at("2027-03-31T12:00:00Z");
  it("flags a key a fortnight after the last booking with nothing more booked", () => {
    expect(keyOverdue({ lastEnd: at("2027-03-10T21:00:00Z"), hasFuture: false, now })).toBe(true);
    expect(keyOverdue({ lastEnd: at("2027-03-25T21:00:00Z"), hasFuture: false, now })).toBe(false);
    expect(keyOverdue({ lastEnd: at("2027-03-10T21:00:00Z"), hasFuture: true, now })).toBe(false);
    expect(keyOverdue({ lastEnd: null, hasFuture: false, now })).toBe(false);
  });
});
