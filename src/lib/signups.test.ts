import { describe, expect, it } from "vitest";
import {
  canSeeDetails,
  checkSlots,
  dayLabel,
  spanLabel,
  cleanNote,
  isOpen,
  lastDayOf,
  MAX_NOTE,
  MAX_TRAIN_DAYS,
  mealTrainSlots,
  placesLine,
  reminderFor,
  sheetLine,
  shownName,
  signUpVerdict,
  slotsInOrder,
  withdrawVerdict,
} from "./signups";

describe("checkSlots", () => {
  it("cleans and keeps a good list", () => {
    const result = checkSlots(
      [
        { label: "  Set up   chairs 9–10am ", on: null, places: 4 },
        { id: "s1", label: "Bring a dessert", on: "2027-02-06", places: 6 },
      ],
      "SHEET",
    );
    expect(result).toEqual({
      ok: true,
      slots: [
        { label: "Set up chairs 9–10am", on: null, places: 4 },
        { id: "s1", label: "Bring a dessert", on: "2027-02-06", places: 6 },
      ],
    });
  });

  it("names every slot that is wrong, not just the first", () => {
    const result = checkSlots(
      [
        { label: "", on: null, places: 1 },
        { label: "Fine", on: null, places: 0 },
        { label: "Also fine", on: "2027-02-30", places: 1 },
      ],
      "SHEET",
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.map((problem) => problem.index)).toEqual([0, 1, 2]);
  });

  it("wants a day for every meal on a meal train", () => {
    const result = checkSlots([{ label: "Dinner", on: null, places: 1 }], "MEAL_TRAIN");
    expect(result.ok).toBe(false);
  });

  it("won't shrink a slot below the people already in it", () => {
    const taken = new Map([["s1", 3]]);
    expect(checkSlots([{ id: "s1", label: "Stewards", on: null, places: 2 }], "SHEET", taken).ok).toBe(false);
    expect(checkSlots([{ id: "s1", label: "Stewards", on: null, places: 3 }], "SHEET", taken).ok).toBe(true);
  });

  it("refuses an empty sheet", () => {
    expect(checkSlots([], "SHEET").ok).toBe(false);
  });
});

describe("mealTrainSlots", () => {
  it("lays out one meal on each chosen weekday", () => {
    // 1 Feb 2027 is a Monday. Mondays, Wednesdays and Fridays for a week.
    const result = mealTrainSlots("2027-02-01", "2027-02-07", [1, 3, 5], "Dinner");
    expect(result).toEqual({
      ok: true,
      slots: [
        { label: "Dinner", on: "2027-02-01", places: 1 },
        { label: "Dinner", on: "2027-02-03", places: 1 },
        { label: "Dinner", on: "2027-02-05", places: 1 },
      ],
    });
  });

  it("refuses backwards dates, no weekdays, and weekdays that never come", () => {
    expect(mealTrainSlots("2027-02-07", "2027-02-01", [1]).ok).toBe(false);
    expect(mealTrainSlots("2027-02-01", "2027-02-07", []).ok).toBe(false);
    // A Monday to a Tuesday holds no Saturday.
    expect(mealTrainSlots("2027-02-01", "2027-02-02", [6]).ok).toBe(false);
  });

  it("stops at a quarter of a year", () => {
    expect(mealTrainSlots("2027-01-01", "2027-04-02", [0, 1, 2, 3, 4, 5, 6]).ok).toBe(true);
    const tooLong = mealTrainSlots("2027-01-01", "2027-04-03", [0, 1, 2, 3, 4, 5, 6]);
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.message).toContain(String(MAX_TRAIN_DAYS));
  });
});

describe("slotsInOrder and lastDayOf", () => {
  const slots = [
    { id: "a", on: null, position: 0 },
    { id: "b", on: "2027-02-03", position: 1 },
    { id: "c", on: "2027-02-01", position: 3 },
    { id: "d", on: "2027-02-01", position: 2 },
  ];

  it("puts dated slots first, by day, then the organiser's order", () => {
    expect(slotsInOrder(slots).map((slot) => slot.id)).toEqual(["d", "c", "b", "a"]);
  });

  it("finds the last day, or none", () => {
    expect(lastDayOf(slots)).toBe("2027-02-03");
    expect(lastDayOf([{ on: null }])).toBeNull();
  });
});

describe("isOpen", () => {
  const now = new Date("2027-02-02T10:00:00Z");
  it("is shut while a draft", () => {
    expect(isOpen({ published: false, closesAt: null, lastDay: null }, "2027-02-02", now)).toBe(false);
  });

  it("shuts at the closing time", () => {
    const sheet = { published: true, closesAt: new Date("2027-02-02T09:00:00Z"), lastDay: null };
    expect(isOpen(sheet, "2027-02-02", now)).toBe(false);
    expect(isOpen({ ...sheet, closesAt: new Date("2027-02-02T11:00:00Z") }, "2027-02-02", now)).toBe(true);
  });

  it("shuts itself once every day has gone, with no closing time set", () => {
    expect(isOpen({ published: true, closesAt: null, lastDay: "2027-02-02" }, "2027-02-02", now)).toBe(true);
    expect(isOpen({ published: true, closesAt: null, lastDay: "2027-02-01" }, "2027-02-02", now)).toBe(false);
  });
});

describe("signUpVerdict and withdrawVerdict", () => {
  const base = { open: true, slotOn: "2027-02-05", places: 2, taken: 1, alreadyIn: false, today: "2027-02-02" };

  it("lets somebody take a free place", () => {
    expect(signUpVerdict(base)).toEqual({ ok: true });
  });

  it("refuses a full slot, but not to somebody already in it changing their note", () => {
    expect(signUpVerdict({ ...base, taken: 2 })).toMatchObject({ ok: false, reason: "full" });
    expect(signUpVerdict({ ...base, taken: 2, alreadyIn: true })).toEqual({ ok: true });
  });

  it("refuses a closed sheet and a day that has gone", () => {
    expect(signUpVerdict({ ...base, open: false })).toMatchObject({ ok: false, reason: "closed" });
    expect(signUpVerdict({ ...base, slotOn: "2027-02-01" })).toMatchObject({ ok: false, reason: "past" });
  });

  it("lets somebody take their name off until the day, not after", () => {
    expect(withdrawVerdict({ open: true, slotOn: "2027-02-02", today: "2027-02-02" })).toEqual({ ok: true });
    expect(withdrawVerdict({ open: true, slotOn: "2027-02-01", today: "2027-02-02" }).ok).toBe(false);
    expect(withdrawVerdict({ open: false, slotOn: null, today: "2027-02-02" }).ok).toBe(false);
  });
});

describe("canSeeDetails", () => {
  const base = { manages: false, ofHousehold: false, holdsPlace: false, lastDay: "2027-02-10", today: "2027-02-05" };

  it("tells the office and the family", () => {
    expect(canSeeDetails({ ...base, manages: true })).toBe(true);
    expect(canSeeDetails({ ...base, ofHousehold: true, today: "2028-01-01" })).toBe(true);
  });

  // The one that matters: the sheet is open to every member, the address isn't.
  it("doesn't tell a member with no place on the sheet", () => {
    expect(canSeeDetails(base)).toBe(false);
  });

  it("tells somebody with a place, until a week after the last day", () => {
    expect(canSeeDetails({ ...base, holdsPlace: true })).toBe(true);
    expect(canSeeDetails({ ...base, holdsPlace: true, today: "2027-02-17" })).toBe(true);
    expect(canSeeDetails({ ...base, holdsPlace: true, today: "2027-02-18" })).toBe(false);
  });
});

describe("the words", () => {
  it("says how full a slot is", () => {
    expect(placesLine(0, 1)).toBe("Free");
    expect(placesLine(1, 1)).toBe("Taken");
    expect(placesLine(0, 4)).toBe("4 places");
    expect(placesLine(3, 4)).toBe("1 of 4 places left");
    expect(placesLine(4, 4)).toBe("Full");
  });

  it("sums a sheet", () => {
    expect(sheetLine([])).toBe("No slots yet");
    expect(sheetLine([{ places: 2, taken: 1 }, { places: 1, taken: 0 }])).toBe("2 places still free");
    expect(sheetLine([{ places: 1, taken: 1 }])).toBe("Every place is taken");
  });

  it("keeps a note short and tidy", () => {
    expect(cleanNote("  lasagne,\n no nuts ")).toBe("lasagne, no nuts");
    expect(cleanNote("   ")).toBeNull();
    expect(cleanNote("x".repeat(500))?.length).toBe(MAX_NOTE);
  });

  it("writes the reminder for each kind of sheet", () => {
    expect(reminderFor({ sheetTitle: "Meals for the Bells", slotLabel: "Dinner", kind: "MEAL_TRAIN", note: "soup" }))
      .toEqual({
        title: "Tomorrow: Meals for the Bells",
        body: "You're down for dinner. You said: soup. The sheet has where to take it.",
      });
    expect(reminderFor({ sheetTitle: "Harvest supper", slotLabel: "Set up chairs", kind: "SHEET", note: null }))
      .toEqual({ title: "Tomorrow: Set up chairs", body: "For Harvest supper." });
  });

  it("never shows another member an email address", () => {
    expect(shownName({ displayName: " Ruth ", name: "Ruth Bell" })).toBe("Ruth");
    expect(shownName({ displayName: null, name: "Ruth Bell" })).toBe("Ruth Bell");
    expect(shownName({ displayName: null, name: null })).toBe("A member");
  });
});

describe("dayLabel and spanLabel", () => {
  it("says a day the way a person does, whatever the server's time zone", () => {
    expect(dayLabel("2027-02-04")).toBe("Thursday 4 February");
    expect(dayLabel("2027-02-04", true)).toBe("4 Feb");
  });

  it("says a span, one day, or nothing", () => {
    expect(spanLabel("2027-02-04", "2027-02-18")).toBe("4 Feb – 18 Feb");
    expect(spanLabel("2027-02-04", "2027-02-04")).toBe("Thursday 4 February");
    expect(spanLabel(null, null)).toBeNull();
  });
});
