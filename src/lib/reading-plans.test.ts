import { describe, expect, it } from "vitest";
import {
  bookKey,
  bookOf,
  dateOfDay,
  dayNumber,
  daysText,
  isVersion,
  MAX_DAYS,
  parseDays,
  progressLine,
  progressOf,
  readingLink,
  reminderFor,
  splitPassages,
  startFor,
} from "./reading-plans";

describe("parseDays", () => {
  it("reads one day a line, with a note after a bar", () => {
    const { days, problems } = parseDays(
      "Genesis 1–2; Psalm 1\nGenesis 3–4 | Who asks the first question in the Bible?",
    );
    expect(problems).toEqual([]);
    expect(days).toEqual([
      { passages: "Genesis 1–2; Psalm 1", note: null },
      { passages: "Genesis 3–4", note: "Who asks the first question in the Bible?" },
    ]);
  });

  it("reads a dash as a catch-up day", () => {
    expect(parseDays("John 1\n-\nJohn 2").days.map((day) => day.passages)).toEqual(["John 1", "", "John 2"]);
  });

  it("lets a catch-up day carry a note", () => {
    expect(parseDays("- | Rest, or catch up").days).toEqual([{ passages: "", note: "Rest, or catch up" }]);
  });

  it("skips blank lines, so a plan can be spaced into weeks", () => {
    expect(parseDays("John 1\n\n\nJohn 2\r\n\r\nJohn 3").days).toHaveLength(3);
  });

  it("refuses a note with nothing to read, and says which line", () => {
    const { days, problems } = parseDays("John 1\n | a thought");
    expect(days).toHaveLength(1);
    expect(problems).toEqual([expect.stringMatching(/^Line 2: .*catch-up day/)]);
  });

  it("refuses an over-long day and an over-long note", () => {
    expect(parseDays("x".repeat(301)).problems[0]).toMatch(/Line 1: .*too long/);
    expect(parseDays(`John 1 | ${"y".repeat(501)}`).problems[0]).toMatch(/note is too long/);
  });

  it("refuses more days than a plan can have", () => {
    const text = Array.from({ length: MAX_DAYS + 1 }, (_, i) => `Psalm ${i + 1}`).join("\n");
    expect(parseDays(text).problems).toEqual([expect.stringMatching(/401 days/)]);
  });

  it("round-trips through the text box", () => {
    const days = [
      { passages: "Genesis 1", note: null },
      { passages: "", note: null },
      { passages: "Genesis 2", note: "Read it slowly" },
      { passages: "", note: "Catch up" },
    ];
    expect(parseDays(daysText(days)).days).toEqual(days);
  });
});

describe("passages and books", () => {
  it("splits a day's reading on semicolons", () => {
    expect(splitPassages("Genesis 1–2; Psalm 1 ;; ")).toEqual(["Genesis 1–2", "Psalm 1"]);
  });

  it("finds the book, including numbered books and books of several words", () => {
    expect(bookOf("Genesis 1–2")).toBe("Genesis");
    expect(bookOf("1 John 3:16–18")).toBe("1 John");
    expect(bookOf("Song of Songs 2")).toBe("Song of Songs");
    expect(bookOf("Psalm 119:1–24")).toBe("Psalm");
    expect(bookOf("Obadiah")).toBe("Obadiah");
    expect(bookOf("2 Corinthians 5")).toBe("2 Corinthians");
  });

  it("doesn't mistake a chapter for a numbered book", () => {
    expect(bookOf("Jude 1")).toBe("Jude");
    expect(bookOf("23")).toBe("");
  });

  it("treats spellings of one book as the same", () => {
    expect(bookKey("Psalms")).toBe(bookKey("psalm"));
    expect(bookKey(" 1  John ")).toBe(bookKey("1 John"));
    expect(bookKey("John")).not.toBe(bookKey("1 John"));
  });
});

describe("readingLink", () => {
  it("links a passage in the plan's translation", () => {
    expect(readingLink("John 3:16–18", "NIVUK")).toBe(
      "https://www.biblegateway.com/passage/?search=John%203%3A16%E2%80%9318&version=NIVUK",
    );
  });

  it("links nowhere without a translation, or with one it doesn't offer", () => {
    expect(readingLink("John 3", null)).toBeNull();
    expect(readingLink("John 3", "EVIL&x=1")).toBeNull();
    expect(isVersion("EVIL&x=1")).toBe(false);
    expect(isVersion(null)).toBe(true);
  });
});

describe("days and dates", () => {
  it("counts day one as the start date", () => {
    expect(dayNumber("2026-12-01", "2026-12-01")).toBe(1);
    expect(dayNumber("2026-12-01", "2026-12-25")).toBe(25);
    expect(dayNumber("2026-12-01", "2026-11-29")).toBe(-1);
  });

  it("crosses a year end and a clock change without losing a day", () => {
    expect(dayNumber("2026-12-31", "2027-01-01")).toBe(2);
    expect(dayNumber("2027-03-27", "2027-03-29")).toBe(3);
    expect(dateOfDay("2026-12-31", 2)).toBe("2027-01-01");
  });

  it("starts a shared plan on its own date, and anything else today", () => {
    expect(startFor({ startsOn: "2026-12-01" }, "2026-12-07")).toBe("2026-12-01");
    expect(startFor({ startsOn: null }, "2026-12-07")).toBe("2026-12-07");
  });
});

describe("progressOf", () => {
  const plan = [
    { day: 1, passages: "John 1" },
    { day: 2, passages: "John 2" },
    { day: 3, passages: "" },
    { day: 4, passages: "John 3" },
    { day: 5, passages: "John 4" },
  ];

  it("counts only days with something to read", () => {
    expect(progressOf(plan, [], 1)).toMatchObject({ total: 4, read: 0, next: 1, percent: 0 });
  });

  it("counts what's behind before today, ignoring the catch-up day", () => {
    expect(progressOf(plan, [], 5)).toMatchObject({ read: 0, behind: 3, today: 5, next: 1 });
  });

  it("doesn't count today's reading as missed until tomorrow", () => {
    expect(progressOf(plan, [1], 4)).toMatchObject({ read: 1, behind: 1, today: 4, next: 2 });
    expect(progressOf(plan, [1, 2], 4).behind).toBe(0);
  });

  it("lets days be read in any order", () => {
    expect(progressOf(plan, [5, 1], 5)).toMatchObject({ read: 2, behind: 2, next: 2 });
  });

  it("is up to date with nothing missed", () => {
    expect(progressOf(plan, [1, 2], 3).behind).toBe(0);
  });

  it("finishes when every reading day is ticked, late or not", () => {
    expect(progressOf(plan, [1, 2, 4, 5], 40)).toMatchObject({ finished: true, percent: 100, next: null, today: 5 });
  });

  it("ignores ticks on days the plan no longer has", () => {
    expect(progressOf(plan, [1, 9, 12], 2)).toMatchObject({ read: 1, percent: 25 });
  });

  it("has nothing behind before it starts", () => {
    expect(progressOf(plan, [], -3)).toMatchObject({ today: 0, behind: 0 });
  });

  it("never finishes a plan with nothing in it", () => {
    expect(progressOf([], [], 1).finished).toBe(false);
  });
});

describe("progressLine", () => {
  const plan = [
    { day: 1, passages: "John 1" },
    { day: 2, passages: "John 2" },
  ];

  it("says how long until it starts", () => {
    expect(progressLine(progressOf(plan, [], 0), 0, 2)).toBe("Starts tomorrow.");
    expect(progressLine(progressOf(plan, [], -4), -4, 2)).toBe("Starts in 5 days.");
  });

  it("says where they are and what's to catch up on, without scolding", () => {
    expect(progressLine(progressOf(plan, [], 2), 2, 2)).toBe("Day 2 of 2 · 1 day to catch up on.");
    expect(progressLine(progressOf(plan, [1], 2), 2, 2)).toBe("Day 2 of 2 · up to date.");
    expect(progressLine(progressOf(plan, [], 1), 1, 2)).toBe("Day 1 of 2 · up to date.");
  });

  it("says when the plan has ended with days still unread", () => {
    expect(progressLine(progressOf(plan, [], 9), 9, 2)).toBe("The plan has ended · 2 days to catch up on.");
  });

  it("says when it's finished", () => {
    expect(progressLine(progressOf(plan, [1, 2], 9), 9, 2)).toBe("Finished — every day read.");
  });
});

describe("reminderFor", () => {
  it("names the passage for one plan", () => {
    expect(reminderFor([{ title: "Advent", passages: "Isaiah 9", slug: "advent" }])).toEqual({
      title: "Today's reading: Isaiah 9",
      body: "Advent",
      url: "/plans/advent",
    });
  });

  it("sends one nudge for several plans, not one each", () => {
    const nudge = reminderFor([
      { title: "Advent", passages: "Isaiah 9", slug: "advent" },
      { title: "Psalms", passages: "Psalm 1", slug: "psalms" },
    ]);
    expect(nudge).toEqual({ title: "Today's readings, from 2 plans", body: "Isaiah 9 · Psalm 1", url: "/plans" });
  });

  it("sends nothing when there is nothing to read", () => {
    expect(reminderFor([])).toBeNull();
  });
});
