import { describe, expect, it } from "vitest";
import type { Session } from "@/lib/checkin";
import {
  FAMILY_CODE_LENGTH,
  LABEL_STOCK_KEYS,
  choicesFor,
  familyCodeFromBytes,
  hashSecret,
  isLabelStock,
  labelsFor,
  pageCss,
  phoneKey,
  qrText,
  readScan,
  readSetupCode,
  readTicket,
  setupCodeFromBytes,
  signTicket,
} from "@/lib/checkin-kiosk";

const today = "2027-01-03";
const room = (over: Partial<Session> = {}): Session => ({
  id: "s1",
  name: "Little Fish",
  date: today,
  room: "Room 2",
  minAge: null,
  maxAge: null,
  closedAt: null,
  ...over,
});

describe("setting a tablet up", () => {
  it("makes a setup code that reads back with lookalikes folded", () => {
    const code = setupCodeFromBytes(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(readSetupCode(code.toLowerCase())).toBe(code.replace("-", ""));
    expect(readSetupCode("ACDE")).toBeNull();
  });

  it("never keeps a secret as given", () => {
    expect(hashSecret("abc")).toHaveLength(64);
    expect(hashSecret("abc")).not.toContain("abc");
  });

  it("knows the label stocks", () => {
    expect(isLabelStock("dymo-30256")).toBe(true);
    expect(isLabelStock("toString")).toBe(false);
    expect(LABEL_STOCK_KEYS.length).toBeGreaterThan(3);
    expect(pageCss("brother-dk11209")).toBe("@page { size: 62mm 29mm; margin: 0; }");
  });
});

describe("finding a family", () => {
  it("reads a scan, a typed code, or nothing", () => {
    const code = familyCodeFromBytes(new Uint8Array(32).map((_, index) => index * 7));
    expect(code).toHaveLength(FAMILY_CODE_LENGTH);
    expect(readScan(qrText(code))).toBe(code);
    expect(readScan(`  ${code.toLowerCase()}\n`)).toBe(code);
    expect(readScan("https://example.com")).toBeNull();
    expect(readScan(`${qrText(code)}X`)).toBeNull();
  });

  it("compares phone numbers by their last nine digits", () => {
    expect(phoneKey("07700 900123")).toBe("700900123");
    expect(phoneKey("+44 7700 900123")).toBe("700900123");
    expect(phoneKey("(0)7700-900-123")).toBe("700900123");
    expect(phoneKey("900123")).toBeNull();
    expect(phoneKey(null)).toBeNull();
  });
});

describe("tickets", () => {
  const body = { kioskId: "k1", householdId: "h1", broughtById: "p1" };
  const now = new Date("2027-01-03T10:00:00Z");

  it("names the family for this tablet, for a few minutes", () => {
    const ticket = signTicket("secret", body, now);
    expect(readTicket("secret", ticket, "k1", now)).toEqual(body);
    expect(readTicket("secret", ticket, "k2", now)).toBeNull();
    expect(readTicket("other", ticket, "k1", now)).toBeNull();
    expect(readTicket("secret", ticket, "k1", new Date(now.getTime() + 11 * 60_000))).toBeNull();
  });

  it("can't be edited to name another family", () => {
    const [, sig] = signTicket("secret", body, now).split(".");
    const forged = Buffer.from(JSON.stringify({ ...body, householdId: "h2", exp: now.getTime() + 60_000 })).toString("base64url");
    expect(readTicket("secret", `${forged}.${sig}`, "k1", now)).toBeNull();
    expect(readTicket("secret", "nonsense", "k1", now)).toBeNull();
  });
});

describe("which room", () => {
  it("picks the only room that fits", () => {
    const sessions = [room({ id: "a", maxAge: 4 }), room({ id: "b", name: "Explorers", minAge: 5, maxAge: 11 })];
    expect(choicesFor(sessions, { dateOfBirth: "2020-06-01" }, null, today)).toMatchObject({ state: "choose", pick: "b" });
  });

  it("lets the family choose when several fit, and notes a missing birthday", () => {
    const choice = choicesFor([room({ id: "a" }), room({ id: "b", minAge: 3 })], { dateOfBirth: null }, null, today);
    expect(choice).toMatchObject({ state: "choose", pick: null });
    if (choice.state === "choose") expect(choice.rooms[1].note).toContain("No birthday on file");
  });

  it("sends them to the desk when nothing fits, saying why", () => {
    expect(choicesFor([room({ maxAge: 4 })], { dateOfBirth: "2015-01-01" }, null, today)).toEqual({
      state: "none",
      reason: "This room is for up to 4; they're 12. Please ask at the desk.",
    });
    expect(choicesFor([room({ closedAt: new Date() })], { dateOfBirth: null }, null, today)).toMatchObject({ state: "none" });
  });

  it("says where a child already is", () => {
    expect(choicesFor([room()], { dateOfBirth: null }, { sessionId: "s1" }, today)).toEqual({
      state: "in",
      sessionId: "s1",
      where: "Little Fish, Room 2",
    });
  });
});

describe("labels", () => {
  const session = { id: "s1", name: "Little Fish", room: "Room 2" };
  const other = { id: "s2", name: "Explorers", room: null };

  it("prints first names only, and a flag rather than the note", () => {
    const { labels } = labelsFor([{ name: "Maya Bell", session, code: "ACDE", medical: true }], today, false);
    expect(labels).toEqual([{ name: "Maya", where: "Little Fish, Room 2", code: "ACDE", flag: true, date: "Sun, Jan 3" }]);
  });

  it("gives one slip per room", () => {
    const { slips } = labelsFor(
      [
        { name: "Maya Bell", session, code: "ACDE", medical: false },
        { name: "Leo Bell", session, code: "ACDE", medical: false },
        { name: "Ava Bell", session: other, code: "FHJK", medical: false },
      ],
      today,
      true,
    );
    expect(slips.map((slip) => [slip.code, slip.names.join("+"), slip.where, slip.screen])).toEqual([
      ["ACDE", "Maya+Leo", "Little Fish, Room 2", true],
      ["FHJK", "Ava", "Explorers", true],
    ]);
  });
});
