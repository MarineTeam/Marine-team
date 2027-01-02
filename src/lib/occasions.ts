import type { GiftSource, OccasionKind, OccasionStatus } from "@prisma/client";
import { compareIsoDates, formatIsoDate, isIsoDate, toIsoDate, type IsoDate } from "@/lib/dates";

/**
 * Baptisms, weddings and funerals: from somebody asking, through booking the
 * date, the minister and the church, preparation and fees, to the entry in
 * the church's own register. The rules, apart from the database
 * (lib/occasions-query.ts).
 *
 * The registers are the church's own books, not the state's. A wedding's
 * legal registration is the registrar's business, and the certificate this
 * prints for one says so.
 */

export type { OccasionKind, OccasionStatus };

export const KIND_LABELS: Record<OccasionKind, string> = { BAPTISM: "Baptism", WEDDING: "Wedding", FUNERAL: "Funeral" };
export const KIND_NOUNS: Record<OccasionKind, string> = { BAPTISM: "baptism", WEDDING: "wedding", FUNERAL: "funeral" };
export const REGISTER_NAMES: Record<OccasionKind, string> = {
  BAPTISM: "Register of baptisms",
  WEDDING: "Register of weddings",
  FUNERAL: "Register of funerals",
};

/** What the form asks for under "who is it for", by kind. */
export const NAMES_LABELS: Record<OccasionKind, string> = {
  BAPTISM: "Who is to be baptised",
  WEDDING: "Both your names",
  FUNERAL: "The name of the person who has died",
};

export const STATUS_LABELS: Record<OccasionStatus, string> = {
  ENQUIRY: "Enquiry",
  BOOKED: "Booked",
  DONE: "Done",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn",
};

export const METHOD_LABELS: Partial<Record<GiftSource, string>> = {
  CASH: "Cash",
  CHEQUE: "Cheque",
  BANK_TRANSFER: "Bank transfer",
  ONLINE: "Card",
  OTHER: "Other",
};

/** The line paid fees go on in the receipts and payments statement. */
export const FEES_LINE = "Fees for baptisms, weddings and funerals";

/** "Wedding: Sam Jones and Alex Smith" — the room booking's title, and the list's. */
export function occasionTitle(kind: OccasionKind, names: string): string {
  return `${KIND_LABELS[kind]}: ${names}`;
}

/** "Saturday 14 June 2027" — built from parts, because locales disagree about the commas. */
export function dateLine(startsAt: Date): string {
  const part = (options: Intl.DateTimeFormatOptions) => startsAt.toLocaleDateString("en-GB", options);
  return `${part({ weekday: "long" })} ${part({ day: "numeric" })} ${part({ month: "long" })} ${part({ year: "numeric" })}`;
}

/** "Saturday 14 June 2027, 14:00" */
export function whenLine(startsAt: Date): string {
  return `${dateLine(startsAt)}, ${startsAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

/** What the person who asked sees: where it's got to, and nothing of the church's notes. */
export function enquirerLine(input: {
  kind: OccasionKind;
  status: OccasionStatus;
  startsAt: Date | null;
  place: string | null;
  minister: string | null;
}): string {
  const noun = KIND_NOUNS[input.kind];
  switch (input.status) {
    case "ENQUIRY":
      return "We've got your enquiry. Somebody from the church will be in touch.";
    case "BOOKED":
      if (!input.startsAt) return `Your ${noun} is booked.`;
      return `Booked for ${whenLine(input.startsAt)}${input.place ? ` at ${input.place}` : ""}${input.minister ? `, with ${input.minister}` : ""}.`;
    case "DONE":
      return input.startsAt ? `The ${noun} took place on ${dateLine(input.startsAt)}.` : `The ${noun} has taken place.`;
    case "DECLINED":
    case "WITHDRAWN":
      return "This request is closed. If that's not what you expected, get in touch with the church.";
  }
}

/** The moves a request can make, and what each needs. */
const MOVES: Record<OccasionStatus, OccasionStatus[]> = {
  ENQUIRY: ["BOOKED", "DECLINED", "WITHDRAWN"],
  BOOKED: ["DONE", "ENQUIRY", "DECLINED", "WITHDRAWN"],
  DONE: ["BOOKED"],
  DECLINED: ["ENQUIRY"],
  WITHDRAWN: ["ENQUIRY"],
};

export function moveProblem(input: {
  from: OccasionStatus;
  to: OccasionStatus;
  startsAt: Date | null;
  ministerId: string | null;
  hasRegisterEntry: boolean;
  now: Date;
}): string | null {
  const { from, to } = input;
  if (from === to) return null;
  if (!MOVES[from].includes(to)) return `A request that's ${STATUS_LABELS[from].toLowerCase()} can't be marked ${STATUS_LABELS[to].toLowerCase()}.`;
  if (to === "BOOKED" && (!input.startsAt || !input.ministerId)) return "Give the date, the time and the minister first.";
  if (to === "DONE" && (!input.startsAt || compareIsoDates(toIsoDate(input.startsAt), toIsoDate(input.now)) > 0)) {
    return "It can't be done before the day.";
  }
  if (from === "DONE" && input.hasRegisterEntry) return "It's in the register. A register entry can't be taken back — add a note to it instead.";
  return null;
}

/** "120", "120.5", "£120.50" → 12050. Null for anything else. */
export function parsePounds(value: string): number | null {
  const match = value.trim().replace(/^£/, "").match(/^(\d{1,6})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
}

export function formatPounds(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function feeProblem({ description, amount }: { description: string; amount: number }): string | null {
  if (!description.trim()) return "Say what the fee is for.";
  if (!Number.isInteger(amount) || amount < 1) return "Give an amount.";
  if (amount > 1_000_000) return "That's more than any fee should be.";
  return null;
}

export function feeTotals(fees: readonly { amount: number; paidOn: unknown }[]): { total: number; paid: number; owed: number } {
  const total = fees.reduce((sum, fee) => sum + fee.amount, 0);
  const paid = fees.filter((fee) => fee.paidOn).reduce((sum, fee) => sum + fee.amount, 0);
  return { total, paid, owed: total - paid };
}

// ---------------------------------------------------------------- registers --

export type BaptismDetails = { dateOfBirth: IsoDate | null; parents: string; godparents: string | null; address: string | null };
export type WeddingDetails = { partyA: string; partyB: string; witnesses: string | null };
export type FuneralDetails = { dateOfDeath: IsoDate | null; age: number | null; disposal: "BURIAL" | "CREMATION" | "OTHER" | null; restingPlace: string | null };
export type RegisterDetails = BaptismDetails | WeddingDetails | FuneralDetails;

export const DISPOSAL_LABELS = { BURIAL: "Burial", CREMATION: "Cremation", OTHER: "Other" } as const;

/**
 * The number the next entry gets: where the register's numbering was set to,
 * or one past the highest already used, whichever is higher — so setting the
 * number can carry on from a paper book, never reuse an entry.
 */
export function nextRegisterNumber(settingNext: number, highestUsed: number): number {
  return Math.max(settingNext, highestUsed + 1);
}

export function registerNumberProblem(next: number, highestUsed: number): string | null {
  if (!Number.isInteger(next) || next < 1) return "Give a whole number.";
  if (next <= highestUsed) return `Entry ${highestUsed} is already in the register, so the next has to be ${highestUsed + 1} or more.`;
  return null;
}

/** Why an entry can't be made as it stands, or null. */
export function entryProblem(kind: OccasionKind, input: { on: IsoDate; name: string; officiant: string; details: RegisterDetails }, today: IsoDate): string | null {
  if (!isIsoDate(input.on)) return "Give the date of the service.";
  if (compareIsoDates(input.on, today) > 0) return "A register entry is made after the service, not before.";
  if (!input.name.trim()) return "Give the name.";
  if (!input.officiant.trim()) return "Give the name of the minister who took the service.";
  if (kind === "BAPTISM") {
    const details = input.details as BaptismDetails;
    if (!details.parents?.trim()) return "Give the parents' names — or, for an adult, write that.";
    if (details.dateOfBirth && compareIsoDates(details.dateOfBirth, input.on) > 0) return "The date of birth is after the baptism.";
  }
  if (kind === "WEDDING") {
    const details = input.details as WeddingDetails;
    if (!details.partyA?.trim() || !details.partyB?.trim()) return "Give both names.";
  }
  if (kind === "FUNERAL") {
    const details = input.details as FuneralDetails;
    if (details.dateOfDeath && compareIsoDates(details.dateOfDeath, input.on) > 0) return "The date of death is after the funeral.";
    if (details.age !== null && (!Number.isInteger(details.age) || details.age < 0 || details.age > 130)) return "That isn't an age.";
  }
  return null;
}

const day = (value: IsoDate) => formatIsoDate(value, { weekday: false, year: true });

/** The register's columns beyond the number, date and name, as label and value. */
export function detailLines(kind: OccasionKind, details: RegisterDetails): [string, string][] {
  const lines: [string, string | null][] =
    kind === "BAPTISM"
      ? [
          ["Date of birth", (details as BaptismDetails).dateOfBirth ? day((details as BaptismDetails).dateOfBirth!) : null],
          ["Parents", (details as BaptismDetails).parents],
          ["Godparents", (details as BaptismDetails).godparents],
          ["Address", (details as BaptismDetails).address],
        ]
      : kind === "WEDDING"
        ? [
            ["Married", `${(details as WeddingDetails).partyA} and ${(details as WeddingDetails).partyB}`],
            ["Witnesses", (details as WeddingDetails).witnesses],
          ]
        : [
            ["Date of death", (details as FuneralDetails).dateOfDeath ? day((details as FuneralDetails).dateOfDeath!) : null],
            ["Age", (details as FuneralDetails).age !== null ? String((details as FuneralDetails).age) : null],
            ["Burial or cremation", (details as FuneralDetails).disposal ? DISPOSAL_LABELS[(details as FuneralDetails).disposal!] : null],
            ["Resting place", (details as FuneralDetails).restingPlace],
          ];
  return lines.filter((line): line is [string, string] => Boolean(line[1]?.trim()));
}

/** What a certificate says. A wedding's says it is not the legal certificate. */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "19 June 2027": a certificate spells the month out. Built from the date's own parts, so no time zone can move it a day. */
export function longDate(value: IsoDate): string {
  const [year, month, dayOfMonth] = value.split("-").map(Number);
  return `${dayOfMonth} ${MONTHS[month - 1]} ${year}`;
}

export function certificateText(
  kind: OccasionKind,
  entry: { number: number; on: IsoDate; name: string; officiant: string },
  church: string,
): { title: string; body: string; reference: string; footnote: string | null } {
  const reference = `Entry ${entry.number} in the ${REGISTER_NAMES[kind].toLowerCase()} of ${church}`;
  if (kind === "BAPTISM") {
    return { title: "Certificate of Baptism", body: `${entry.name} was baptised at ${church} on ${longDate(entry.on)}.`, reference, footnote: null };
  }
  if (kind === "WEDDING") {
    return {
      title: "Certificate of Marriage Service",
      body: `${entry.name} were married at ${church} on ${longDate(entry.on)}.`,
      reference,
      footnote: "This is the church's record of the service. It is not a legal certificate of marriage.",
    };
  }
  return { title: "Record of Funeral", body: `The funeral of ${entry.name} took place at ${church} on ${longDate(entry.on)}.`, reference, footnote: null };
}

const csvCell = (value: string | number | null) => {
  const text = value === null ? "" : String(value);
  // A leading = + - @ would be read as a formula by a spreadsheet.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** A register as a spreadsheet: one row per entry, the margin notes in the last column. */
export function registerCsv(
  kind: OccasionKind,
  entries: readonly { number: number; on: IsoDate; name: string; officiant: string; details: RegisterDetails; notes: string[] }[],
): string {
  const detailHeads =
    kind === "BAPTISM"
      ? ["Date of birth", "Parents", "Godparents", "Address"]
      : kind === "WEDDING"
        ? ["First", "Second", "Witnesses"]
        : ["Date of death", "Age", "Burial or cremation", "Resting place"];
  const detailValues = (details: RegisterDetails): (string | number | null)[] => {
    if (kind === "BAPTISM") {
      const d = details as BaptismDetails;
      return [d.dateOfBirth, d.parents, d.godparents, d.address];
    }
    if (kind === "WEDDING") {
      const d = details as WeddingDetails;
      return [d.partyA, d.partyB, d.witnesses];
    }
    const d = details as FuneralDetails;
    return [d.dateOfDeath, d.age, d.disposal ? DISPOSAL_LABELS[d.disposal] : null, d.restingPlace];
  };
  const rows = [
    ["No.", "Date", "Name", ...detailHeads, "Officiant", "Notes"],
    ...entries.map((entry) => [entry.number, entry.on, entry.name, ...detailValues(entry.details), entry.officiant, entry.notes.join(" | ")]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}
