import { describe, expect, it } from "vitest";
import {
  ageOn,
  ageProblem,
  clearanceDay,
  contactsFrom,
  dateSpan,
  isOpen,
  isTripSession,
  leaderReason,
  leadersNeeded,
  missingFrom,
  nights,
  payProblem,
  readTripCheckout,
  scheduleFor,
  scheduleProblem,
  standing,
  tripCheckoutForm,
  tripProblem,
  tripReceipts,
  wipeDay,
  wipeDue,
} from "@/lib/trips";

const plan = [
  { dueOn: "2027-03-01", amount: 5000 },
  { dueOn: "2027-05-01", amount: 7500 },
  { dueOn: "2027-06-15", amount: 7500 },
];

describe("dates", () => {
  it("writes a span the way a letter home would", () => {
    expect(dateSpan("2027-07-03", "2027-07-05")).toBe("3–5 July 2027");
    expect(dateSpan("2027-06-30", "2027-07-02")).toBe("30 June – 2 July 2027");
    expect(dateSpan("2027-12-30", "2028-01-02")).toBe("30 December 2027 – 2 January 2028");
    expect(dateSpan("2027-07-03", "2027-07-03")).toBe("3 July 2027");
  });

  it("counts nights across the clocks changing", () => {
    expect(nights("2027-03-27", "2027-03-29")).toBe(2);
    expect(nights("2027-07-03", "2027-07-03")).toBe(0);
  });

  it("closes the day before unless a day is set", () => {
    expect(isOpen({ closesOn: null, startsOn: "2027-07-03" }, "2027-07-02")).toBe(true);
    expect(isOpen({ closesOn: null, startsOn: "2027-07-03" }, "2027-07-03")).toBe(false);
    expect(isOpen({ closesOn: "2027-06-01", startsOn: "2027-07-03" }, "2027-06-02")).toBe(false);
  });
});

describe("ages", () => {
  it("counts a birthday on the day", () => {
    expect(ageOn("2015-07-03", "2027-07-03")).toBe(12);
    expect(ageOn("2015-07-04", "2027-07-03")).toBe(11);
    expect(ageOn("2016-02-29", "2027-02-28")).toBe(10);
  });

  it("takes the age on the first day of the trip", () => {
    const trip = { minAge: 11, maxAge: 14, startsOn: "2027-07-03" };
    expect(ageProblem("2016-07-03", trip)).toBeNull();
    expect(ageProblem("2016-07-04", trip)).toBe("This trip is for ages 11 to 14. On 3 July 2027 they'll be 10.");
    expect(ageProblem("2012-07-02", trip)).toMatch(/they'll be 15/);
    expect(ageProblem(null, trip)).toMatch(/date of birth/);
  });

  it("asks nothing when there's no age range", () => {
    expect(ageProblem(null, { minAge: null, maxAge: null, startsOn: "2027-07-03" })).toBeNull();
    expect(ageProblem("2020-01-01", { minAge: 8, maxAge: null, startsOn: "2027-07-03" })).toBe(
      "This trip is for 8 and over. On 3 July 2027 they'll be 7.",
    );
  });
});

describe("payment plans", () => {
  it("must add up to the price and finish by the first day", () => {
    expect(scheduleProblem(plan, 20000, "2027-07-03")).toBeNull();
    expect(scheduleProblem(plan, 21000, "2027-07-03")).toBe("The payments come to £200.00, not the price of £210.00.");
    expect(scheduleProblem([{ dueOn: "2027-07-04", amount: 100 }], 100, "2027-07-03")).toMatch(/by the first day/);
    expect(scheduleProblem([{ dueOn: "2027-05-01", amount: 50 }, { dueOn: "2027-05-01", amount: 50 }], 100, "2027-07-03")).toMatch(/same day/);
    expect(scheduleProblem([], 100, "2027-07-03")).toBeNull();
    expect(scheduleProblem(plan, 0, "2027-07-03")).toMatch(/free trip/);
  });

  it("scales a funded place and keeps the pennies", () => {
    const half = scheduleFor(plan, 20000, 10001, "2027-01-10");
    expect(half.map((row) => row.amount)).toEqual([2500, 3750, 3751]);
    expect(half.reduce((sum, row) => sum + row.amount, 0)).toBe(10001);
    expect(scheduleFor(plan, 20000, 0, "2027-01-10")).toEqual([]);
  });

  it("is all due on booking with no plan", () => {
    expect(scheduleFor([], 4000, 4000, "2027-01-10")).toEqual([{ dueOn: "2027-01-10", amount: 4000 }]);
  });
});

describe("standing", () => {
  it("knows what's due now and what comes next", () => {
    const now = standing(plan, 3000, "2027-04-01");
    expect(now).toMatchObject({ total: 20000, owed: 17000, dueNow: 2000, behind: true, paidUp: false });
    expect(now.next).toEqual({ dueOn: "2027-05-01", amount: 7500 });
  });

  it("clears the next payment when somebody pays ahead", () => {
    const ahead = standing(plan, 9000, "2027-04-01");
    expect(ahead.dueNow).toBe(0);
    expect(ahead.next).toEqual({ dueOn: "2027-05-01", amount: 3500 });
    expect(standing(plan, 20000, "2027-04-01")).toMatchObject({ paidUp: true, next: null, owed: 0 });
  });

  it("refuses a card payment that is too much or too small", () => {
    expect(payProblem(5000, 4000)).toMatch(/more than the £40.00/);
    expect(payProblem(20, 4000)).toMatch(/too small/);
    expect(payProblem(100, 0)).toMatch(/nothing left/);
    expect(payProblem(4000, 4000)).toBeNull();
  });
});

describe("leaders", () => {
  it("needs one per ratio and never fewer than two", () => {
    expect(leadersNeeded(0, 8)).toBe(0);
    expect(leadersNeeded(3, 8)).toBe(2);
    expect(leadersNeeded(16, 8)).toBe(2);
    expect(leadersNeeded(17, 8)).toBe(3);
  });

  it("says why a leader isn't counted in a trip's words", () => {
    expect(leaderReason([{ kind: "BACKGROUND_CHECK", state: "expired" }], false)).toBe("A criminal-records check won't be current on the last day.");
    expect(leaderReason([{ kind: "REFERENCES", state: "missing" }, { kind: "TRAINING", state: "expired" }], true)).toBe(
      "No record of references; safeguarding training has run out.",
    );
  });

  it("judges clearances on the last day until it's over", () => {
    expect(clearanceDay({ endsOn: "2027-07-05" }, "2027-01-01")).toBe("2027-07-05");
    expect(clearanceDay({ endsOn: "2027-07-05" }, "2027-08-01")).toBe("2027-08-01");
  });
});

describe("details", () => {
  it("go the chosen number of days after the last day", () => {
    const trip = { endsOn: "2027-07-05", wipeAfterDays: 14 };
    expect(wipeDay(trip)).toBe("2027-07-19");
    expect(wipeDue(trip, "2027-07-18")).toBe(false);
    expect(wipeDue(trip, "2027-07-19")).toBe(true);
    expect(wipeDay({ endsOn: "2027-07-05", wipeAfterDays: 0 })).toBe("2027-07-06");
  });

  it("reads contacts back safely", () => {
    expect(contactsFrom([{ name: "Ann", relation: "Mum", phone: "07700" }, { name: "", phone: "1" }, "x"])).toEqual([
      { name: "Ann", relation: "Mum", phone: "07700" },
    ]);
    expect(contactsFrom(null)).toEqual([]);
  });

  it("lists who's missing from a count", () => {
    expect(missingFrom([{ id: "a" }, { id: "b" }, { id: "c" }], ["a", "c", "z"])).toEqual([{ id: "b" }]);
  });
});

describe("paying online", () => {
  const form = tripCheckoutForm({
    signupId: "s1",
    tripId: "t1",
    title: "Summer camp",
    childName: "Sam",
    amount: 5000,
    email: "p@example.test",
    returnUrl: "https://church.example/trips/summer",
  });

  it("marks the checkout as a trip's", () => {
    expect(form.get("metadata[kind]")).toBe("trip");
    expect(form.get("line_items[0][price_data][unit_amount]")).toBe("5000");
    expect(form.get("success_url")).toBe("https://church.example/trips/summer?paid=1");
    expect(isTripSession({ metadata: { kind: "trip" } })).toBe(true);
    expect(isTripSession({ metadata: { kind: "ticket" } })).toBe(false);
  });

  it("reads a paid checkout and nothing else", () => {
    const event = {
      type: "checkout.session.completed",
      created: 1_800_000_000,
      data: { object: { id: "cs_1", payment_status: "paid", amount_total: 5000, payment_intent: "pi_1", metadata: { kind: "trip", signup: "s1", trip: "t1" } } },
    };
    expect(readTripCheckout(event)).toEqual({
      externalId: "cs_1",
      signupId: "s1",
      tripId: "t1",
      amount: 5000,
      paymentRef: "pi_1",
      paidAt: new Date(1_800_000_000_000),
    });
    expect(readTripCheckout({ ...event, data: { object: { ...event.data.object, payment_status: "unpaid" } } })).toBeNull();
    expect(readTripCheckout({ ...event, data: { object: { ...event.data.object, metadata: { kind: "ticket" } } } })).toBeNull();
  });
});

describe("setting up", () => {
  const trip = {
    startsOn: "2027-07-03",
    endsOn: "2027-07-05",
    minAge: 11,
    maxAge: 14,
    closesOn: null,
    published: true,
    consentText: "I agree.",
    price: 20000,
    instalments: plan,
  };

  it("checks the dates, the ages, the consent and the plan", () => {
    expect(tripProblem(trip)).toBeNull();
    expect(tripProblem({ ...trip, endsOn: "2027-07-02" })).toMatch(/end before/);
    expect(tripProblem({ ...trip, minAge: 15 })).toMatch(/youngest age/);
    expect(tripProblem({ ...trip, closesOn: "2027-07-03" })).toMatch(/close before/);
    expect(tripProblem({ ...trip, consentText: " " })).toMatch(/agree to/);
    expect(tripProblem({ ...trip, consentText: "", published: false })).toBeNull();
    expect(tripProblem({ ...trip, price: 100 })).toMatch(/come to/);
  });
});

describe("the accounts", () => {
  it("takes a refund off in the year it was made", () => {
    const receipts = tripReceipts([
      { amount: 5000, refunded: 0, paidOn: new Date("2027-03-01"), refundedOn: null, trip: { fundId: "youth" } },
      { amount: 7500, refunded: 2500, paidOn: new Date("2027-05-01"), refundedOn: new Date("2028-01-10"), trip: null },
    ]);
    expect(receipts).toEqual([
      { fundId: "youth", amount: 5000, receivedOn: "2027-03-01", line: "Youth trips" },
      { fundId: null, amount: 7500, receivedOn: "2027-05-01", line: "Youth trips" },
      { fundId: null, amount: -2500, receivedOn: "2028-01-10", line: "Youth trips" },
    ]);
  });
});
