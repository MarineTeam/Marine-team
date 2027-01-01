import { describe, expect, it } from "vitest";
import {
  countRows,
  mapColumns,
  membershipKey,
  parseAmount,
  parseChange,
  parseCsv,
  parseDate,
  parseRole,
  parseSource,
  planGifts,
  planMembership,
  planPeople,
  templateFor,
} from "./csv-import";

const parsed = (text: string) => {
  const result = parseCsv(text);
  if ("error" in result) throw new Error(result.error);
  return result;
};

describe("parseCsv", () => {
  it("reads a plain file", () => {
    expect(parsed("Name,Household\nAnn Smith,Smith\nBob Smith,Smith\n")).toEqual({
      header: ["Name", "Household"],
      rows: [
        ["Ann Smith", "Smith"],
        ["Bob Smith", "Smith"],
      ],
    });
  });

  it("reads quoted fields, doubled quotes, delimiters and line breaks inside quotes", () => {
    const { rows } = parsed('Name,Address\n"O\'Brien, Mary","1 Church Lane\nLeeds"\n"Say ""hi""",x\n');
    expect(rows).toEqual([
      ["O'Brien, Mary", "1 Church Lane\nLeeds"],
      ['Say "hi"', "x"],
    ]);
  });

  it("copes with Windows line endings, a byte-order mark and blank lines", () => {
    expect(parsed("﻿Name\r\nAnn\r\n\r\nBob\r\n").rows).toEqual([["Ann"], ["Bob"]]);
  });

  it("reads semicolons and tabs, as some spreadsheets write them", () => {
    expect(parsed("Name;Amount\nAnn;25,50\n").rows).toEqual([["Ann", "25,50"]]);
    expect(parsed("Name\tAmount\nAnn\t25\n").rows).toEqual([["Ann", "25"]]);
  });

  it("keeps a last row with no line break after it", () => {
    expect(parsed("Name\nAnn").rows).toEqual([["Ann"]]);
  });

  it("refuses a quote that never closes, an empty file and a too-long one", () => {
    expect(parseCsv('Name\n"Ann')).toHaveProperty("error");
    expect(parseCsv("")).toHaveProperty("error");
    expect(parseCsv("Name\n" + "Ann\n".repeat(6000))).toHaveProperty("error");
  });

  it("stays fast on a file built to make a parser re-scan", () => {
    const hostile = "a," + '"'.repeat(200_001);
    const started = performance.now();
    parseCsv(hostile);
    parseCsv(`Name\n${"\"x\"\",".repeat(100_000)}`);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe("mapColumns", () => {
  it("knows what other systems call things", () => {
    const { map, missing, ignored } = mapColumns("PEOPLE", ["Forename", "Surname", "DOB", "Family Group", "Postal Address", "Shoe size"]);
    expect(map).toEqual({ firstName: 0, lastName: 1, dateOfBirth: 2, household: 3, address: 4 });
    expect(missing).toEqual([]);
    expect(ignored).toEqual(["Shoe size"]);
  });

  it("ignores case, spacing and punctuation in a header", () => {
    expect(mapColumns("GIFTS", [" date_received ", "AMOUNT", "Fund-Name"]).map).toEqual({ date: 0, amount: 1, fund: 2 });
  });

  it("says what's missing", () => {
    expect(mapColumns("PEOPLE", ["Household"]).missing).toEqual(["a name (or first name and last name)"]);
    expect(mapColumns("GIFTS", ["Date"]).missing).toEqual(["Amount", "Fund"]);
    expect(mapColumns("MEMBERSHIP", ["Name", "Date"]).missing).toEqual(["Change"]);
  });

  it("gives each column to one field only", () => {
    // "Name" could be a gift's giver; it is, once, and not twice.
    expect(mapColumns("GIFTS", ["Date", "Amount", "Fund", "Name"]).map.giver).toBe(3);
  });

  it("offers a template every column of which it reads back", () => {
    for (const kind of ["PEOPLE", "GIFTS", "MEMBERSHIP"] as const) {
      const header = templateFor(kind).trim().split(",");
      const { missing, ignored } = mapColumns(kind, header);
      expect({ kind, missing, ignored }).toEqual({ kind, missing: [], ignored: [] });
    }
  });
});

describe("parseDate", () => {
  const iso = (raw: string) => {
    const result = parseDate(raw);
    return result.ok ? result.value.toISOString().slice(0, 10) : result.error;
  };

  it("reads ISO dates and UK day-first dates", () => {
    expect(iso("2025-04-03")).toBe("2025-04-03");
    expect(iso("03/04/2025")).toBe("2025-04-03");
    expect(iso("3/4/2025")).toBe("2025-04-03");
    expect(iso("03-04-2025")).toBe("2025-04-03");
    expect(iso("03.04.2025")).toBe("2025-04-03");
  });

  it("refuses month-first rather than reading it the other way round", () => {
    expect(iso("04/13/2025")).toMatch(/month\/day order/);
  });

  it("refuses two-digit years, impossible dates and nonsense", () => {
    expect(iso("03/04/25")).toMatch(/two-digit year/);
    expect(iso("31/02/2025")).toMatch(/isn't a real date/);
    expect(iso("next Tuesday")).toMatch(/isn't a date/);
    expect(iso("1066-10-14")).toMatch(/out of range/);
  });
});

describe("parseAmount", () => {
  const pence = (raw: string) => {
    const result = parseAmount(raw);
    return result.ok ? result.value : result.error;
  };

  it("reads amounts into pence", () => {
    expect(pence("25")).toBe(2500);
    expect(pence("25.5")).toBe(2550);
    expect(pence("£1,234.50")).toBe(123450);
    expect(pence(" 0.01 ")).toBe(1);
  });

  it("refuses a decimal comma, negatives, nothing and too much", () => {
    expect(typeof pence("25,50")).toBe("string");
    expect(typeof pence("-5")).toBe("string");
    expect(typeof pence("0")).toBe("string");
    expect(typeof pence("10000000")).toBe("string");
    expect(typeof pence("twenty")).toBe("string");
  });
});

describe("parseRole, parseSource, parseChange", () => {
  it("reads roles, defaulting to adult", () => {
    expect(parseRole("")).toEqual({ ok: true, value: "ADULT" });
    expect(parseRole("Daughter")).toEqual({ ok: true, value: "CHILD" });
    expect(parseRole("cat").ok).toBe(false);
  });

  it("reads how a gift was given", () => {
    expect(parseSource("Standing Order")).toEqual({ ok: true, value: "BANK_TRANSFER" });
    expect(parseSource("chq")).toEqual({ ok: true, value: "CHEQUE" });
    expect(parseSource("")).toEqual({ ok: true, value: "OTHER" });
    expect(parseSource("goats").ok).toBe(false);
  });

  it("reads membership changes, and refuses ones that don't say how", () => {
    expect(parseChange("Baptised")).toEqual({ ok: true, value: "BAPTISM" });
    expect(parseChange("Transferred out")).toEqual({ ok: true, value: "TRANSFER_OUT" });
    const joined = parseChange("Joined");
    expect(joined.ok === false && joined.error).toMatch(/doesn't say how they joined/);
    const left = parseChange("left");
    expect(left.ok === false && left.error).toMatch(/doesn't say why they left/);
  });
});

describe("planPeople", () => {
  const { header, rows } = parsed(
    [
      "First name,Surname,Household,Role,DOB",
      "Ann,Smith,Smith,adult,01/02/1980",
      "Tom,Smith,Smith,child,",
      "Ruth,Jones,,,",
      "ann,SMITH,Smith,,",
      ",,,,",
      "Kim,Lee,,cat,",
      "Joe,Bloggs,,,31/02/1990",
    ].join("\n"),
  );
  const plan = planPeople(rows, mapColumns("PEOPLE", header).map, new Set(["ruth jones"]));

  it("plans new people with their household, role and birthday", () => {
    expect(plan[0]).toMatchObject({ line: 2, status: "create", value: { displayName: "Ann Smith", household: "Smith", role: "ADULT" } });
    expect(plan[0].value?.dateOfBirth?.toISOString().slice(0, 10)).toBe("1980-02-01");
    expect(plan[1]).toMatchObject({ status: "create", value: { role: "CHILD" } });
  });

  it("leaves somebody already on file alone", () => {
    expect(plan[2]).toMatchObject({ status: "exists", message: "Already here — left as it is." });
  });

  it("refuses the same name twice in one file, whatever its case", () => {
    expect(plan[3]).toMatchObject({ line: 5, status: "error" });
    expect(plan[3].message).toMatch(/line 2/);
  });

  it("refuses a row with no name, an unknown role and an impossible date, saying which line", () => {
    expect(plan.slice(4).map((row) => [row.line, row.status])).toEqual([
      [6, "error"],
      [7, "error"],
      [8, "error"],
    ]);
  });

  it("counts", () => {
    expect(countRows(plan)).toEqual({ create: 2, exists: 1, error: 4 });
  });
});

describe("planGifts", () => {
  const lookups = {
    funds: new Map([["general fund", "fund1"]]),
    people: new Map([["ann smith", "p1"]]),
    references: new Set(["import:R1"]),
  };
  const { header, rows } = parsed(
    [
      "Date,Amount,Fund,Donor,Method,Reference",
      "03/04/2025,£25.00,General Fund,Ann Smith,cash,R1",
      "04/04/2025,10,general fund,,plate,R2",
      "05/04/2025,10,Roof Appeal,,cash,R3",
      "05/04/2025,10,General Fund,Ann Smyth,cash,R4",
      "06/04/2025,10,General Fund,,cash,R2",
    ].join("\n"),
  );
  const plan = planGifts(rows, mapColumns("GIFTS", header).map, lookups);

  it("recognises a gift already imported by its reference", () => {
    expect(plan[0]).toMatchObject({ status: "exists" });
  });

  it("takes a gift with no giver, as a collection has none", () => {
    expect(plan[1]).toMatchObject({ status: "create", value: { amount: 1000, fundId: "fund1", giverId: null, source: "CASH", externalId: "import:R2" } });
  });

  it("refuses a fund or a giver that isn't on file, rather than inventing one", () => {
    expect(plan[2].message).toMatch(/no fund called "Roof Appeal"/);
    expect(plan[3].message).toMatch(/Nobody called "Ann Smyth"/);
  });

  it("refuses the same reference twice in one file", () => {
    expect(plan[4]).toMatchObject({ status: "error" });
    expect(plan[4].message).toMatch(/line 3/);
  });
});

describe("planMembership", () => {
  const on = new Date(Date.UTC(2020, 5, 7));
  const lookups = { people: new Map([["ann smith", "p1"]]), recorded: new Set([membershipKey("p1", "BAPTISM", on)]) };
  const { header, rows } = parsed(
    ["Name,Change,Date", "Ann Smith,baptism,07/06/2020", "Ann Smith,transfer out,01/01/2024", "Ann Smith,left,01/01/2024", "Bob,baptism,01/01/2024"].join("\n"),
  );
  const plan = planMembership(rows, mapColumns("MEMBERSHIP", header).map, lookups);

  it("leaves a change already on the roll alone, and plans a new one", () => {
    expect(plan[0]).toMatchObject({ status: "exists" });
    expect(plan[1]).toMatchObject({ status: "create", value: { personId: "p1", change: "TRANSFER_OUT" } });
  });

  it("refuses a change that doesn't say why, and somebody not on file", () => {
    expect(plan[2].message).toMatch(/why they left/);
    expect(plan[3].message).toMatch(/Nobody called "Bob"/);
  });
});
