import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cutoffFor, infoFor, MONTH_CHOICES, NOT_COVERED, periodLabel, periodProblem, RETENTION_KINDS } from "./retention";

describe("cutoffFor", () => {
  it("goes back whole calendar months, to the same moment", () => {
    expect(cutoffFor(new Date("2026-03-15T04:45:00Z"), 12).toISOString()).toBe("2025-03-15T04:45:00.000Z");
    expect(cutoffFor(new Date("2026-03-15T04:45:00Z"), 1).toISOString()).toBe("2026-02-15T04:45:00.000Z");
  });

  it("crosses year boundaries", () => {
    expect(cutoffFor(new Date("2026-01-10T00:00:00Z"), 3).toISOString()).toBe("2025-10-10T00:00:00.000Z");
    expect(cutoffFor(new Date("2026-01-10T00:00:00Z"), 120).toISOString()).toBe("2016-01-10T00:00:00.000Z");
  });

  it("lands on the last day of a shorter month rather than spilling into the next", () => {
    expect(cutoffFor(new Date("2026-03-31T12:00:00Z"), 1).toISOString()).toBe("2026-02-28T12:00:00.000Z");
    expect(cutoffFor(new Date("2028-03-31T12:00:00Z"), 1).toISOString()).toBe("2028-02-29T12:00:00.000Z");
  });
});

describe("periodProblem", () => {
  it("always allows keeping", () => {
    expect(periodProblem("PRAYER_REQUESTS", null)).toBeNull();
  });

  it("allows every offered period for every kind whose minimum it meets", () => {
    for (const { kind, minMonths } of RETENTION_KINDS) {
      for (const months of MONTH_CHOICES) {
        expect(periodProblem(kind, months) === null).toBe(months >= minMonths);
      }
    }
  });

  it("refuses nonsense", () => {
    expect(periodProblem("INBOX", 0)).not.toBeNull();
    expect(periodProblem("INBOX", -3)).not.toBeNull();
    expect(periodProblem("INBOX", 2.5)).not.toBeNull();
    expect(periodProblem("INBOX", 5000)).not.toBeNull();
  });
});

describe("the list", () => {
  it("covers every kind in the schema, and only those", () => {
    // A kind added to the enum without a description here would be offered
    // with no words; one described here but not in the enum couldn't be saved.
    const schema = readFileSync(new URL("../../prisma/schema.prisma", import.meta.url), "utf8");
    const block = /enum RetentionKind \{([^}]*)\}/.exec(schema)![1];
    const inSchema = block.split("\n").map((line) => line.trim()).filter((line) => /^[A-Z_]+$/.test(line));
    expect(RETENTION_KINDS.map((entry) => entry.kind).sort()).toEqual(inSchema.sort());
  });

  it("describes every kind, and suggests a period it allows", () => {
    for (const entry of RETENTION_KINDS) {
      expect(entry.covers.length).toBeGreaterThan(20);
      expect(periodProblem(entry.kind, entry.suggestedMonths)).toBeNull();
      expect(MONTH_CHOICES).toContain(entry.suggestedMonths);
    }
  });

  it("names what isn't covered, and why", () => {
    expect(NOT_COVERED.map((entry) => entry.label)).toEqual(
      expect.arrayContaining(["Gifts, Gift Aid declarations and claims", "Children's check-in records", "The membership roll"]),
    );
    for (const entry of NOT_COVERED) expect(entry.why.length).toBeGreaterThan(20);
  });

  it("finds a kind's description, and refuses one it doesn't know", () => {
    expect(infoFor("LIVE_CHAT").label).toBe("Live chat");
    expect(() => infoFor("NOPE" as never)).toThrow();
  });
});

describe("periodLabel", () => {
  it("reads naturally", () => {
    expect(periodLabel(null)).toBe("Keep");
    expect(periodLabel(1)).toBe("1 month");
    expect(periodLabel(6)).toBe("6 months");
    expect(periodLabel(12)).toBe("12 months");
    expect(periodLabel(24)).toBe("2 years");
    expect(periodLabel(120)).toBe("10 years");
  });
});
