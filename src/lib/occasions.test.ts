import { describe, expect, it } from "vitest";
import {
  certificateText,
  longDate,
  detailLines,
  enquirerLine,
  entryProblem,
  feeProblem,
  feeTotals,
  formatPounds,
  moveProblem,
  nextRegisterNumber,
  occasionTitle,
  parsePounds,
  registerCsv,
  registerNumberProblem,
} from "@/lib/occasions";

const now = new Date("2027-06-14T12:00:00Z");

describe("moveProblem", () => {
  const base = { startsAt: new Date("2027-06-20T13:00:00Z"), ministerId: "m", hasRegisterEntry: false, now };
  it("books an enquiry once it has a date and a minister", () => {
    expect(moveProblem({ ...base, from: "ENQUIRY", to: "BOOKED" })).toBeNull();
    expect(moveProblem({ ...base, from: "ENQUIRY", to: "BOOKED", ministerId: null })).toMatch(/minister/);
    expect(moveProblem({ ...base, from: "ENQUIRY", to: "BOOKED", startsAt: null })).toMatch(/date/);
  });
  it("won't mark it done before the day", () => {
    expect(moveProblem({ ...base, from: "BOOKED", to: "DONE" })).toMatch(/before the day/);
    expect(moveProblem({ ...base, from: "BOOKED", to: "DONE", startsAt: new Date("2027-06-14T15:00:00Z") })).toBeNull();
  });
  it("won't skip straight from an enquiry to done, or reopen something in the register", () => {
    expect(moveProblem({ ...base, from: "ENQUIRY", to: "DONE" })).toMatch(/can't be marked done/);
    expect(moveProblem({ ...base, from: "DONE", to: "BOOKED", hasRegisterEntry: true })).toMatch(/register/);
    expect(moveProblem({ ...base, from: "DONE", to: "BOOKED" })).toBeNull();
  });
  it("lets a closed request be opened again", () => {
    expect(moveProblem({ ...base, from: "DECLINED", to: "ENQUIRY" })).toBeNull();
    expect(moveProblem({ ...base, from: "WITHDRAWN", to: "BOOKED" })).toMatch(/can't/);
  });
});

describe("enquirerLine", () => {
  it("says where it has got to, and nothing more", () => {
    expect(enquirerLine({ kind: "WEDDING", status: "ENQUIRY", startsAt: null, place: null, minister: null })).toMatch(/got your enquiry/);
    const booked = enquirerLine({ kind: "WEDDING", status: "BOOKED", startsAt: new Date("2027-06-19T13:00:00Z"), place: "St Mary's", minister: "Rev. Ruth Bell" });
    expect(booked).toMatch(/^Booked for Saturday 19 June 2027, \d\d:\d\d at St Mary's, with Rev\. Ruth Bell\.$/);
    expect(enquirerLine({ kind: "BAPTISM", status: "DONE", startsAt: new Date("2027-06-13T11:00:00Z"), place: null, minister: null })).toBe("The baptism took place on Sunday 13 June 2027.");
    expect(enquirerLine({ kind: "FUNERAL", status: "DECLINED", startsAt: null, place: null, minister: null })).toMatch(/closed/);
  });
});

describe("money", () => {
  it("reads pounds as typed", () => {
    expect(parsePounds("120")).toBe(12000);
    expect(parsePounds("£120.5")).toBe(12050);
    expect(parsePounds("0.99")).toBe(99);
    expect(parsePounds("12,00")).toBeNull();
    expect(parsePounds("-3")).toBeNull();
  });
  it("writes pence as pounds", () => {
    expect(formatPounds(12050)).toBe("£120.50");
  });
  it("checks a fee", () => {
    expect(feeProblem({ description: "Organist", amount: 8000 })).toBeNull();
    expect(feeProblem({ description: " ", amount: 8000 })).toMatch(/what the fee/);
    expect(feeProblem({ description: "Organist", amount: 0 })).toMatch(/amount/);
  });
  it("totals what's paid and owed", () => {
    expect(feeTotals([{ amount: 100, paidOn: "2027-01-01" }, { amount: 250, paidOn: null }])).toEqual({ total: 350, paid: 100, owed: 250 });
  });
});

describe("register numbering", () => {
  it("carries on from a paper book, never reusing a number", () => {
    expect(nextRegisterNumber(1, 0)).toBe(1);
    expect(nextRegisterNumber(348, 0)).toBe(348);
    expect(nextRegisterNumber(348, 350)).toBe(351);
    expect(registerNumberProblem(349, 350)).toMatch(/351 or more/);
    expect(registerNumberProblem(351, 350)).toBeNull();
    expect(registerNumberProblem(0, 0)).toMatch(/whole number/);
  });
});

describe("entryProblem", () => {
  const baptism = { on: "2027-06-13", name: "Amelia Rose Carter", officiant: "Ruth Bell", details: { dateOfBirth: "2027-01-02", parents: "Jo and Sam Carter", godparents: null, address: null } };
  it("accepts a complete entry", () => {
    expect(entryProblem("BAPTISM", baptism, "2027-06-14")).toBeNull();
  });
  it("is made after the service, with a name and an officiant", () => {
    expect(entryProblem("BAPTISM", { ...baptism, on: "2027-06-15" }, "2027-06-14")).toMatch(/after the service/);
    expect(entryProblem("BAPTISM", { ...baptism, officiant: "" }, "2027-06-14")).toMatch(/minister/);
  });
  it("checks what each register needs", () => {
    expect(entryProblem("BAPTISM", { ...baptism, details: { ...baptism.details, parents: "" } }, "2027-06-14")).toMatch(/parents/);
    expect(entryProblem("BAPTISM", { ...baptism, details: { ...baptism.details, dateOfBirth: "2027-07-01" } }, "2027-06-14")).toMatch(/after the baptism/);
    expect(entryProblem("WEDDING", { ...baptism, details: { partyA: "Sam", partyB: "", witnesses: null } }, "2027-06-14")).toMatch(/both names/);
    expect(entryProblem("FUNERAL", { ...baptism, details: { dateOfDeath: "2027-06-20", age: 80, disposal: null, restingPlace: null } }, "2027-06-14")).toMatch(/after the funeral/);
    expect(entryProblem("FUNERAL", { ...baptism, details: { dateOfDeath: null, age: 200, disposal: null, restingPlace: null } }, "2027-06-14")).toMatch(/age/);
  });
});

describe("what a register shows", () => {
  it("lists the details that were given", () => {
    expect(detailLines("FUNERAL", { dateOfDeath: "2027-06-01", age: 88, disposal: "CREMATION", restingPlace: null })).toEqual([
      ["Date of death", "Jun 1 2027"],
      ["Age", "88"],
      ["Burial or cremation", "Cremation"],
    ]);
  });
  it("prints a certificate, and says a wedding's isn't the legal one", () => {
    const entry = { number: 12, on: "2027-06-19", name: "Sam Jones and Alex Smith", officiant: "Ruth Bell" };
    const wedding = certificateText("WEDDING", entry, "St Mary's");
    expect(wedding.body).toBe("Sam Jones and Alex Smith were married at St Mary's on 19 June 2027.");
    expect(longDate("2027-01-01")).toBe("1 January 2027");
    expect(wedding.reference).toBe("Entry 12 in the register of weddings of St Mary's");
    expect(wedding.footnote).toMatch(/not a legal certificate/);
    expect(certificateText("BAPTISM", { ...entry, name: "Amelia" }, "St Mary's").footnote).toBeNull();
  });
  it("writes a spreadsheet that a formula can't hide in", () => {
    const csv = registerCsv("WEDDING", [
      { number: 1, on: "2027-06-19", name: "Sam and Alex", officiant: "Ruth Bell", details: { partyA: "Sam Jones", partyB: "=HYPERLINK(1)", witnesses: "Jo, Kim" }, notes: ["Corrected spelling"] },
    ]);
    expect(csv).toBe('No.,Date,Name,First,Second,Witnesses,Officiant,Notes\n1,2027-06-19,Sam and Alex,Sam Jones,\'=HYPERLINK(1),"Jo, Kim",Ruth Bell,Corrected spelling\n');
  });
  it("titles a booking by what and who", () => {
    expect(occasionTitle("FUNERAL", "Harold Briggs")).toBe("Funeral: Harold Briggs");
  });
});
