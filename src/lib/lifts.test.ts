import { describe, expect, it } from "vitest";
import {
  allowedActions,
  areasProblem,
  checkAction,
  detailsVisible,
  isPaused,
  matchLabel,
  needsClearance,
  noticeFor,
  pairingProblem,
  seatsLeft,
  shortName,
} from "./lifts";

const base = {
  sameUser: false,
  offerActive: true,
  requestActive: true,
  request: { passengers: 1, withChild: false, withAdultAtRisk: false },
  driverCleared: false,
  seats: 3,
  agreedPassengers: 0,
};

describe("who may do what", () => {
  it("lets the one asked answer, and the one asking take it back", () => {
    expect(allowedActions({ status: "PROPOSED", askedBy: "RIDER" }, "DRIVER")).toEqual(["agree", "decline"]);
    expect(allowedActions({ status: "PROPOSED", askedBy: "RIDER" }, "RIDER")).toEqual(["withdraw"]);
  });
  it("lets either stop an agreed lift, and nobody touch a finished one", () => {
    expect(allowedActions({ status: "AGREED", askedBy: "RIDER" }, "RIDER")).toEqual(["end"]);
    expect(allowedActions({ status: "AGREED", askedBy: "RIDER" }, "DRIVER")).toEqual(["end"]);
    expect(allowedActions({ status: "ENDED", askedBy: "RIDER" }, "DRIVER")).toEqual([]);
    expect(allowedActions({ status: "DECLINED", askedBy: "RIDER" }, "RIDER")).toEqual([]);
  });
  it("says where each action leads, and why one can't be done", () => {
    expect(checkAction({ status: "PROPOSED", askedBy: "DRIVER" }, "RIDER", "agree")).toEqual({ ok: true, status: "AGREED" });
    expect(checkAction({ status: "PROPOSED", askedBy: "DRIVER" }, "DRIVER", "withdraw")).toEqual({ ok: true, status: "DECLINED" });
    expect(checkAction({ status: "AGREED", askedBy: "DRIVER" }, "RIDER", "end")).toEqual({ ok: true, status: "ENDED" });
    expect(checkAction({ status: "PROPOSED", askedBy: "DRIVER" }, "DRIVER", "agree")).toEqual({
      ok: false,
      message: "You asked — it's for them to say yes.",
    });
    expect(checkAction({ status: "ENDED", askedBy: "DRIVER" }, "RIDER", "end").ok).toBe(false);
  });
});

describe("pairingProblem", () => {
  it("puts an ordinary lift together", () => {
    expect(pairingProblem(base)).toBeNull();
  });
  it("refuses a child's lift with a driver who isn't cleared", () => {
    const child = { ...base, request: { ...base.request, withChild: true } };
    expect(pairingProblem(child)).toContain("current safeguarding clearance");
    expect(pairingProblem({ ...child, driverCleared: true })).toBeNull();
    expect(pairingProblem({ ...base, request: { ...base.request, withAdultAtRisk: true } })).toContain("clearance");
  });
  it("refuses when the car is full", () => {
    expect(pairingProblem({ ...base, agreedPassengers: 3 })).toBe("There aren't enough seats left in that car.");
    expect(pairingProblem({ ...base, agreedPassengers: 2, request: { ...base.request, passengers: 2 } })).toContain("seats");
  });
  it("refuses yourself, and anybody paused", () => {
    expect(pairingProblem({ ...base, sameUser: true })).toBe("You can't give yourself a lift.");
    expect(pairingProblem({ ...base, offerActive: false })).toContain("aren't giving lifts");
    expect(pairingProblem({ ...base, requestActive: false })).toContain("don't need a lift");
  });
});

describe("details and pauses", () => {
  it("shows details only in an agreed lift", () => {
    expect(detailsVisible("AGREED", false, false)).toBe(true);
    expect(detailsVisible("PROPOSED", false, true)).toBe(false);
    expect(detailsVisible("ENDED", false, true)).toBe(false);
  });
  it("hides them again, and pauses the lift, when a needed clearance lapses", () => {
    expect(detailsVisible("AGREED", true, false)).toBe(false);
    expect(isPaused("AGREED", true, false)).toBe(true);
    expect(isPaused("AGREED", true, true)).toBe(false);
    expect(isPaused("PROPOSED", true, false)).toBe(false);
    expect(matchLabel({ status: "AGREED", askedBy: "RIDER" }, "DRIVER", true)).toContain("Paused");
  });
  it("labels each state from where the reader stands", () => {
    expect(matchLabel({ status: "PROPOSED", askedBy: "RIDER" }, "RIDER", false)).toBe("Waiting for them to answer");
    expect(matchLabel({ status: "PROPOSED", askedBy: "RIDER" }, "DRIVER", false)).toBe("Asking you");
    expect(matchLabel({ status: "AGREED", askedBy: "RIDER" }, "DRIVER", false)).toBe("Agreed");
  });
});

describe("small things", () => {
  it("knows who needs a cleared driver", () => {
    expect(needsClearance({ withChild: true, withAdultAtRisk: false })).toBe(true);
    expect(needsClearance({ withChild: false, withAdultAtRisk: false })).toBe(false);
  });
  it("counts seats", () => {
    expect(seatsLeft(3, 1)).toBe(2);
    expect(seatsLeft(3, 5)).toBe(0);
  });
  it("shortens names for strangers and lock screens", () => {
    expect(shortName("Ruth Bell")).toBe("Ruth B.");
    expect(shortName("Mary Anne van der berg")).toBe("Mary B.");
    expect(shortName("Cher")).toBe("Cher");
    expect(shortName("  ")).toBe("A member");
  });
  it("words each notice for the other person", () => {
    expect(noticeFor("ask", "RIDER", "Ruth Bell", "Northside").title).toBe("Ruth B. would like a lift");
    expect(noticeFor("ask", "DRIVER", "Sam Kay", "Northside").title).toBe("Sam K. can give you a lift");
    expect(noticeFor("agree", "DRIVER", "Sam Kay", "Northside").body).toContain("details");
    expect(noticeFor("withdraw", "DRIVER", "Sam Kay", "Northside").title).toBe("Sam K. took back their offer");
    expect(noticeFor("end", "RIDER", "Ruth Bell", "Northside").title).toBe("Ruth B. has stopped the lift");
  });
  it("checks the admin's list of areas", () => {
    expect(areasProblem(["Northside", "Old Town"])).toBeNull();
    expect(areasProblem(["Northside", " northside "])).toBe('"northside" is in the list twice.');
    expect(areasProblem(["Northside", " "])).toBe("An area needs a name.");
  });
});
