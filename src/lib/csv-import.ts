import type { GiftSource, HouseholdRole, ImportKind, MembershipChange } from "@prisma/client";
import { z } from "zod";
import { isPlausibleName, normalizeName, toDisplayName } from "@/lib/names";

/**
 * Bringing records in from a spreadsheet: the rules, apart from the database.
 *
 * The deepest features here — Gift Aid, statements, the membership roll — are
 * only worth anything with history behind them, and a church moving from
 * another system has years of it that nobody will retype. So: people and
 * households, gifts, and membership changes, from a CSV.
 *
 * What makes it safe enough to point at real records:
 *
 *  - **It only adds.** A row that matches something already here is reported
 *    and left alone — never updated, never merged — so an import can't quietly
 *    change a record somebody has kept by hand.
 *  - **Nothing happens until the preview is clean.** Every row is checked and
 *    labelled (create / already here / problem, with the reason), and a file
 *    with any problem imports nothing. Half an import is worse than none.
 *  - **Nothing ambiguous is guessed.** "03/04/2025" is the 3rd of April, as a
 *    UK church writes it; "13/25/2025" is refused rather than turned around;
 *    "joined" is refused rather than recorded as a baptism; an unknown fund or
 *    giver is refused rather than invented.
 *  - **Every import can be undone** — see lib/csv-import-query.ts.
 *
 * Every function here walks its input once; nothing can backtrack.
 */

export const MAX_ROWS = 5000;
export const MAX_BYTES = 2_000_000;

/** What the screen sends: which kind, the file's text, and its name for the history. */
export const importRequestSchema = z.object({
  kind: z.enum(["PEOPLE", "GIFTS", "MEMBERSHIP"]),
  text: z.string().max(MAX_BYTES),
  filename: z.string().trim().max(200).nullish(),
});
const MAX_CELL = 2000;
const MAX_COLUMNS = 60;

// ------------------------------------------------------------------ CSV ---

export type ParsedCsv = { header: string[]; rows: string[][] };

/**
 * Which character separates the columns: a comma, or a semicolon (what Excel
 * writes where a comma is the decimal point), or a tab. Read from the first
 * line, outside quotes.
 */
function delimiterOf(text: string): string {
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === "\n" || char === "\r")) break;
    else if (!quoted && char in counts) counts[char as keyof typeof counts]++;
  }
  if (counts["\t"] > counts[","] && counts["\t"] >= counts[";"]) return "\t";
  return counts[";"] > counts[","] ? ";" : ",";
}

/**
 * A CSV file into a header and rows (RFC 4180, plus what spreadsheets really
 * write): quoted fields, doubled quotes inside them, line breaks inside
 * quotes, CRLF or LF, a byte-order mark, and blank lines, which are skipped.
 *
 * One pass, character by character — a state machine, not a regular
 * expression — so a hostile file costs what its length costs.
 */
export function parseCsv(input: string): ParsedCsv | { error: string } {
  if (input.length > MAX_BYTES) return { error: "That file is too big — split it into smaller files of a few thousand rows." };
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const delimiter = delimiterOf(text);

  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let atStart = true; // at the start of a cell, where a quote opens a quoted field

  const endCell = () => {
    row.push(cell);
    cell = "";
    atStart = true;
  };
  const endRow = () => {
    endCell();
    // A line with nothing on it is not a row.
    if (row.length > 1 || row[0].trim() !== "") records.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && atStart) {
      quoted = true;
      atStart = false;
    } else if (char === delimiter) {
      endCell();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else {
      cell += char;
      atStart = false;
    }
    if (cell.length > MAX_CELL) return { error: `A cell on row ${records.length + 1} is longer than ${MAX_CELL} characters.` };
    if (row.length > MAX_COLUMNS) return { error: `Row ${records.length + 1} has more than ${MAX_COLUMNS} columns.` };
    if (records.length > MAX_ROWS + 1) return { error: `That's more than ${MAX_ROWS} rows — split it into smaller files.` };
  }
  if (quoted) return { error: "A quote is opened and never closed, so the file can't be read as rows." };
  if (cell !== "" || row.length > 0) endRow();

  if (records.length === 0) return { error: "That file is empty." };
  const [header, ...rows] = records;
  return { header: header.map((name) => name.trim()), rows };
}

// -------------------------------------------------------------- columns ---

type FieldSpec = { key: string; label: string; aliases: readonly string[] };

/** The columns each kind of import understands, and what other systems call them. */
export const FIELDS: Record<ImportKind, readonly FieldSpec[]> = {
  PEOPLE: [
    { key: "name", label: "Name", aliases: ["name", "full name", "display name", "person", "member name"] },
    { key: "firstName", label: "First name", aliases: ["first name", "firstname", "forename", "given name", "first"] },
    { key: "lastName", label: "Last name", aliases: ["last name", "lastname", "surname", "family name", "last"] },
    { key: "household", label: "Household", aliases: ["household", "household name", "family group", "family"] },
    { key: "role", label: "Adult or child", aliases: ["role", "household role", "relationship", "adult or child", "age group"] },
    { key: "dateOfBirth", label: "Date of birth", aliases: ["date of birth", "dob", "birthday", "birth date", "born"] },
    { key: "address", label: "Address", aliases: ["address", "home address", "postal address"] },
  ],
  GIFTS: [
    { key: "date", label: "Date", aliases: ["date", "gift date", "date given", "date received", "received", "given"] },
    { key: "amount", label: "Amount", aliases: ["amount", "value", "gift amount", "total", "sum"] },
    { key: "fund", label: "Fund", aliases: ["fund", "fund name", "designation", "account"] },
    { key: "giver", label: "Giver", aliases: ["giver", "donor", "name", "person", "from", "donor name"] },
    { key: "source", label: "How it was given", aliases: ["source", "method", "payment method", "type", "how given", "how it was given"] },
    { key: "reference", label: "Reference", aliases: ["reference", "ref", "transaction id", "receipt", "receipt number", "id"] },
    { key: "note", label: "Note", aliases: ["note", "notes", "memo", "comment"] },
  ],
  MEMBERSHIP: [
    { key: "name", label: "Name", aliases: ["name", "person", "member", "member name", "full name"] },
    { key: "change", label: "Change", aliases: ["change", "event", "type", "status", "action", "reason"] },
    { key: "date", label: "Date", aliases: ["date", "on", "effective date", "when", "date of change"] },
    { key: "congregation", label: "Congregation", aliases: ["congregation", "church", "from or to", "church name"] },
    { key: "note", label: "Note", aliases: ["note", "notes", "comment"] },
  ],
};

/** "Date of Birth", "date_of_birth" and " DOB " are the same column. */
const headerKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export type ColumnMap = Record<string, number>;

/**
 * Which column holds which field, from the header row. The first column to
 * match a field wins; a column matches at most one field. Columns nobody
 * claims are reported, so a misspelt header is noticed rather than ignored.
 */
export function mapColumns(kind: ImportKind, header: readonly string[]): {
  map: ColumnMap;
  missing: string[];
  ignored: string[];
} {
  const map: ColumnMap = {};
  const used = new Set<number>();
  for (const field of FIELDS[kind]) {
    const index = header.findIndex((name, at) => !used.has(at) && field.aliases.includes(headerKey(name)));
    if (index !== -1) {
      map[field.key] = index;
      used.add(index);
    }
  }
  const missing: string[] = [];
  if (kind === "PEOPLE" && map.name === undefined && map.firstName === undefined && map.lastName === undefined) {
    missing.push("a name (or first name and last name)");
  }
  if (kind === "GIFTS") for (const key of ["date", "amount", "fund"]) if (map[key] === undefined) missing.push(labelOf(kind, key));
  if (kind === "MEMBERSHIP") for (const key of ["name", "change", "date"]) if (map[key] === undefined) missing.push(labelOf(kind, key));
  const ignored = header.filter((name, at) => !used.has(at) && name.trim() !== "");
  return { map, missing, ignored };
}

function labelOf(kind: ImportKind, key: string): string {
  return FIELDS[kind].find((field) => field.key === key)?.label ?? key;
}

/** A blank header row for each kind, to fill in — the template the screen offers. */
export function templateFor(kind: ImportKind): string {
  const keys: Record<ImportKind, string[]> = {
    PEOPLE: ["name", "household", "role", "dateOfBirth", "address"],
    GIFTS: ["date", "amount", "fund", "giver", "source", "reference", "note"],
    MEMBERSHIP: ["name", "change", "date", "congregation", "note"],
  };
  return keys[kind].map((key) => labelOf(kind, key)).join(",") + "\n";
}

// --------------------------------------------------------------- values ---

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const fail = (error: string): Parsed<never> => ({ ok: false, error });

function realDate(year: number, month: number, day: number): Date | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

/**
 * A date as a UK spreadsheet writes one: 2025-04-03, or 03/04/2025 (day
 * first) with slashes, dashes or dots. Two-digit years and impossible dates
 * are refused, and so is month-first — "04/13/2025" is a US date, and
 * reading it the other way round would be wrong silently.
 */
export function parseDate(raw: string): Parsed<Date> {
  const value = raw.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const uk = iso ? null : /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(value);
  if (!iso && !uk) return fail(`"${value}" isn't a date this can read — use 2025-04-03 or 03/04/2025.`);
  const [year, month, day] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : [Number(uk![3]), Number(uk![2]), Number(uk![1])];
  if (uk && uk[3].length !== 4) return fail(`"${value}" has a two-digit year — write the year in full.`);
  if (uk && month > 12 && day <= 12) {
    return fail(`"${value}" looks like month/day order. This needs day/month, as in 03/04/2025 for 3 April.`);
  }
  const date = realDate(year, month, day);
  if (!date) return fail(`"${value}" isn't a real date.`);
  if (year < 1900 || date.getTime() > Date.now() + 366 * 86_400_000) return fail(`"${value}" is out of range.`);
  return ok(date);
}

/**
 * An amount of money into pence: "25", "25.50", "£1,234.50", "1 234,50" is
 * refused (a decimal comma is too easily a thousands separator read wrong).
 * Must be more than nothing and less than ten million.
 */
export function parseAmount(raw: string): Parsed<number> {
  const value = raw.trim().replace(/^[£$€]\s*/, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(/\s+/g, "");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(value)) return fail(`"${raw.trim()}" isn't an amount this can read — use 25 or 1234.50.`);
  const [whole, fraction = ""] = value.split(".");
  const pence = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (pence <= 0) return fail("An amount has to be more than nothing.");
  if (pence >= 1_000_000_000) return fail(`"${raw.trim()}" is more than this will record in one gift.`);
  return ok(pence);
}

const word = (value: string) => value.toLowerCase().replace(/[^a-z]+/g, " ").trim();

export function parseRole(raw: string): Parsed<HouseholdRole> {
  const value = word(raw);
  if (!value || ["adult", "parent", "guardian", "head", "spouse", "partner", "husband", "wife", "grandparent"].includes(value)) {
    return ok("ADULT");
  }
  if (["child", "son", "daughter", "dependant", "dependent", "minor", "young person", "youth"].includes(value)) return ok("CHILD");
  return fail(`"${raw.trim()}" — say adult or child.`);
}

export function parseSource(raw: string): Parsed<GiftSource> {
  const value = word(raw);
  if (!value || value === "other") return ok("OTHER");
  if (["cash", "plate", "collection", "envelope"].includes(value)) return ok("CASH");
  if (["cheque", "check", "chq"].includes(value)) return ok("CHEQUE");
  if (["bank transfer", "transfer", "standing order", "bacs", "faster payment", "direct debit", "so", "dd"].includes(value)) {
    return ok("BANK_TRANSFER");
  }
  if (["online", "card", "web", "website", "online giving", "stripe", "paypal"].includes(value)) return ok("ONLINE");
  return fail(`"${raw.trim()}" — say cash, cheque, bank transfer, online or other.`);
}

/**
 * A membership change. Only the words that say *how* somebody joined or left:
 * "joined" or "left" on their own are refused, because the roll records
 * baptisms and transfers differently, and guessing would put a wrong fact in
 * the one record whose point is to be right about the past.
 */
export function parseChange(raw: string): Parsed<MembershipChange> {
  const value = word(raw);
  const table: Record<string, MembershipChange> = {
    baptism: "BAPTISM",
    baptised: "BAPTISM",
    baptized: "BAPTISM",
    profession: "PROFESSION",
    "profession of faith": "PROFESSION",
    confirmed: "PROFESSION",
    confirmation: "PROFESSION",
    "transfer in": "TRANSFER_IN",
    "transferred in": "TRANSFER_IN",
    restored: "RESTORED",
    reinstated: "RESTORED",
    death: "DEATH",
    died: "DEATH",
    deceased: "DEATH",
    "transfer out": "TRANSFER_OUT",
    "transferred out": "TRANSFER_OUT",
    request: "REQUEST",
    "at own request": "REQUEST",
    resigned: "REQUEST",
    lapsed: "LAPSED",
    removed: "LAPSED",
  };
  const change = table[value];
  if (change) return ok(change);
  if (["joined", "join", "added", "new member"].includes(value)) {
    return fail(`"${raw.trim()}" doesn't say how they joined — use baptism, profession, transfer in or restored.`);
  }
  if (["left", "leave", "removed from roll"].includes(value)) {
    return fail(`"${raw.trim()}" doesn't say why they left — use death, transfer out, request or lapsed.`);
  }
  return fail(`"${raw.trim()}" isn't a membership change this knows.`);
}

// ------------------------------------------------------------- planning ---

export type RowStatus = "create" | "exists" | "error";
export type PlannedRow<T> = { line: number; status: RowStatus; message: string | null; summary: string; value: T | null };

const cellOf = (row: readonly string[], map: ColumnMap, key: string) => (map[key] === undefined ? "" : (row[map[key]] ?? "").trim());

export type PersonRow = {
  normalizedName: string;
  displayName: string;
  household: string | null;
  role: HouseholdRole;
  dateOfBirth: Date | null;
  address: string | null;
};

/**
 * People rows against who is already here. A name already on file is "already
 * here" and left alone; a name twice in the same file is a problem, because
 * two people with one name can't be told apart afterwards. The line numbers
 * count the header as line 1, as a spreadsheet does.
 */
export function planPeople(rows: readonly string[][], map: ColumnMap, existing: ReadonlySet<string>): PlannedRow<PersonRow>[] {
  const seen = new Map<string, number>();
  return rows.map((row, index) => {
    const line = index + 2;
    const raw = cellOf(row, map, "name") || [cellOf(row, map, "firstName"), cellOf(row, map, "lastName")].filter(Boolean).join(" ");
    const summary = raw || "(no name)";
    const error = (message: string): PlannedRow<PersonRow> => ({ line, status: "error", message, summary, value: null });
    if (!isPlausibleName(raw)) return error(raw ? `"${raw}" doesn't look like a name.` : "There's no name on this row.");
    const normalizedName = normalizeName(raw);
    if (seen.has(normalizedName)) return error(`The same name is on line ${seen.get(normalizedName)} — two people with one name can't be told apart.`);
    seen.set(normalizedName, line);

    const role = parseRole(cellOf(row, map, "role"));
    if (!role.ok) return error(role.error);
    const dobRaw = cellOf(row, map, "dateOfBirth");
    const dob = dobRaw ? parseDate(dobRaw) : null;
    if (dob && !dob.ok) return error(dob.error);

    const household = cellOf(row, map, "household");
    const value: PersonRow = {
      normalizedName,
      displayName: toDisplayName(raw),
      household: household ? toDisplayName(household) : null,
      role: role.value,
      dateOfBirth: dob?.ok ? dob.value : null,
      address: cellOf(row, map, "address") || null,
    };
    if (existing.has(normalizedName)) {
      return { line, status: "exists", message: "Already here — left as it is.", summary: value.displayName, value };
    }
    return { line, status: "create", message: value.household ? `In the ${value.household} household.` : null, summary: value.displayName, value };
  });
}

export type GiftRow = {
  givenAt: Date;
  amount: number;
  fundId: string;
  giverId: string | null;
  source: GiftSource;
  externalId: string | null;
  note: string | null;
};

/**
 * Gift rows against the funds and people already here. A fund or giver that
 * isn't on file is a problem rather than something to create — funds are set
 * up on purpose, and a giver who doesn't match is far more often a spelling
 * than a new person. A row may name no giver at all: a cash collection has
 * none. With a reference, a gift already imported is recognised and skipped.
 */
export function planGifts(
  rows: readonly string[][],
  map: ColumnMap,
  lookups: { funds: ReadonlyMap<string, string>; people: ReadonlyMap<string, string>; references: ReadonlySet<string> },
): PlannedRow<GiftRow>[] {
  const seenRefs = new Map<string, number>();
  return rows.map((row, index) => {
    const line = index + 2;
    const fundName = cellOf(row, map, "fund");
    const giverName = cellOf(row, map, "giver");
    const amountRaw = cellOf(row, map, "amount");
    const summary = [cellOf(row, map, "date"), amountRaw, fundName, giverName].filter(Boolean).join(" · ") || "(empty)";
    const error = (message: string): PlannedRow<GiftRow> => ({ line, status: "error", message, summary, value: null });

    const date = parseDate(cellOf(row, map, "date"));
    if (!date.ok) return error(date.error);
    const amount = parseAmount(amountRaw);
    if (!amount.ok) return error(amount.error);
    const fundId = lookups.funds.get(normalizeName(fundName));
    if (!fundId) return error(fundName ? `There's no fund called "${fundName}" — set it up first, or fix the spelling.` : "There's no fund on this row.");
    let giverId: string | null = null;
    if (giverName) {
      giverId = lookups.people.get(normalizeName(giverName)) ?? null;
      if (!giverId) return error(`Nobody called "${giverName}" is on file — import people first, or fix the spelling.`);
    }
    const source = parseSource(cellOf(row, map, "source"));
    if (!source.ok) return error(source.error);

    const reference = cellOf(row, map, "reference");
    const externalId = reference ? `import:${reference}` : null;
    if (externalId && seenRefs.has(externalId)) return error(`The same reference is on line ${seenRefs.get(externalId)}.`);
    if (externalId) seenRefs.set(externalId, line);

    const value: GiftRow = {
      givenAt: date.value,
      amount: amount.value,
      fundId,
      giverId,
      source: source.value,
      externalId,
      note: cellOf(row, map, "note") || null,
    };
    if (externalId && lookups.references.has(externalId)) {
      return { line, status: "exists", message: "Already imported (same reference) — left as it is.", summary, value };
    }
    return { line, status: "create", message: null, summary, value };
  });
}

export type MembershipRow = { personId: string; change: MembershipChange; on: Date; congregation: string | null; note: string | null };

/** Membership rows against the people on file and the changes already recorded for them. */
export function planMembership(
  rows: readonly string[][],
  map: ColumnMap,
  lookups: { people: ReadonlyMap<string, string>; recorded: ReadonlySet<string> },
): PlannedRow<MembershipRow>[] {
  const seen = new Map<string, number>();
  return rows.map((row, index) => {
    const line = index + 2;
    const name = cellOf(row, map, "name");
    const summary = [name, cellOf(row, map, "change"), cellOf(row, map, "date")].filter(Boolean).join(" · ") || "(empty)";
    const error = (message: string): PlannedRow<MembershipRow> => ({ line, status: "error", message, summary, value: null });

    const personId = name ? lookups.people.get(normalizeName(name)) : undefined;
    if (!personId) return error(name ? `Nobody called "${name}" is on file — import people first, or fix the spelling.` : "There's no name on this row.");
    const change = parseChange(cellOf(row, map, "change"));
    if (!change.ok) return error(change.error);
    const on = parseDate(cellOf(row, map, "date"));
    if (!on.ok) return error(on.error);

    const key = membershipKey(personId, change.value, on.value);
    if (seen.has(key)) return error(`The same change is on line ${seen.get(key)}.`);
    seen.set(key, line);
    const value: MembershipRow = {
      personId,
      change: change.value,
      on: on.value,
      congregation: cellOf(row, map, "congregation") || null,
      note: cellOf(row, map, "note") || null,
    };
    if (lookups.recorded.has(key)) {
      return { line, status: "exists", message: "Already on the roll — left as it is.", summary, value };
    }
    return { line, status: "create", message: null, summary, value };
  });
}

/** How a recorded membership change is recognised: who, what, and which day. */
export function membershipKey(personId: string, change: MembershipChange, on: Date): string {
  return `${personId}|${change}|${on.toISOString().slice(0, 10)}`;
}

export function countRows(rows: readonly { status: RowStatus }[]) {
  return {
    create: rows.filter((row) => row.status === "create").length,
    exists: rows.filter((row) => row.status === "exists").length,
    error: rows.filter((row) => row.status === "error").length,
  };
}
