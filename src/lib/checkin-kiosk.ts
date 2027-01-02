import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { CODE_ALPHABET, eligibility, normalizeCode, type Session } from "@/lib/checkin";
import { formatIsoDate, type IsoDate } from "@/lib/dates";

/**
 * Self check-in at the door — the rules, with no database near them.
 *
 * A family finds themselves on a tablet by a QR code or a phone number, picks
 * who is coming in, and a label printer beside it prints a name label for each
 * child and a slip for the grown-up. Everything about *whether* a child may be
 * signed in is the desk's own rule (lib/checkin.ts); this file adds what a
 * tablet nobody is standing at needs on top:
 *
 *   - **The tablet is not an account.** It holds a secret of its own that
 *     opens self check-in and nothing else, got by typing a short setup code
 *     made in admin. Lose the tablet and it's signed out from there.
 *   - **A lookup is a look at a family.** Typing a phone number shows that
 *     family's children's first names, so lookups are counted per tablet per
 *     minute and only answered on a day a room is open.
 *   - **What the tablet is told, it can only use on that family.** A lookup
 *     hands back a signed ticket naming the household; checking in takes the
 *     ticket, not a household id the page could have made up.
 *   - **A label never carries a medical note.** It carries a flag that there
 *     is one — "see the register" — so the room leader knows to look. The
 *     note stays on the register, where somebody can act on it.
 *   - **A lost slip is a desk conversation.** The tablet prints a child's label
 *     again if the printer jams, but never a second collection slip: that
 *     would let anybody who knows a family's phone number print one.
 */

/** The cookie the tablet's secret lives in. */
export const KIOSK_COOKIE = "marine-kiosk";
/** A year: a tablet by the door is set up once. Revoking it is the way out. */
export const KIOSK_COOKIE_DAYS = 365;
/** How long a setup code works. Long enough to walk to the door with it. */
export const SETUP_MINUTES = 15;
export const SETUP_LENGTH = 8;
/** Family lookups one tablet may make a minute. A queue manages ten. */
export const LOOKUPS_PER_MINUTE = 30;
/** How long a lookup's ticket lasts: long enough to pick who's coming in. */
export const TICKET_MINUTES = 10;
/** A screen left with a family on it goes back to the start after this long. */
export const IDLE_SECONDS = 60;
/** A family code's length: long enough that nobody guesses one. */
export const FAMILY_CODE_LENGTH = 16;
/** What the QR code says, so the tablet knows a scan when it sees one. */
export const QR_PREFIX = "marine-checkin:";

/** The label stocks the printers churches use take. Width first, as printed. */
export const LABEL_STOCKS = {
  "dymo-30256": { name: "Dymo 30256 (59 × 102 mm)", width: 102, height: 59 },
  "dymo-30252": { name: "Dymo 30252 address (28 × 89 mm)", width: 89, height: 28 },
  "brother-dk11209": { name: "Brother DK-11209 (29 × 62 mm)", width: 62, height: 29 },
  "brother-dk11202": { name: "Brother DK-11202 (62 × 100 mm)", width: 100, height: 62 },
  "zebra-4x2": { name: "4 × 2 inch (Zebra and others)", width: 101.6, height: 50.8 },
} as const;
export type LabelStock = keyof typeof LABEL_STOCKS;
export const LABEL_STOCK_KEYS = Object.keys(LABEL_STOCKS) as [LabelStock, ...LabelStock[]];
export const DEFAULT_STOCK: LabelStock = "dymo-30256";

export function isLabelStock(value: string): value is LabelStock {
  return Object.prototype.hasOwnProperty.call(LABEL_STOCKS, value);
}

/** A stored secret: the setup code, the tablet's token. Never kept as given. */
export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

function fromAlphabet(bytes: Uint8Array, length: number): string {
  let out = "";
  for (let index = 0; index < length; index += 1) {
    out += CODE_ALPHABET[bytes[index % bytes.length] % CODE_ALPHABET.length];
  }
  return out;
}

/** A setup code from random bytes, as shown: `ACDE-FHJK`. */
export function setupCodeFromBytes(bytes: Uint8Array): string {
  const code = fromAlphabet(bytes, SETUP_LENGTH);
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** What somebody typed as a setup code, with lookalikes folded, or null. */
export function readSetupCode(raw: string): string | null {
  const code = normalizeCode(raw);
  return code.length === SETUP_LENGTH ? code : null;
}

/** A family's code from random bytes. */
export function familyCodeFromBytes(bytes: Uint8Array): string {
  return fromAlphabet(bytes, FAMILY_CODE_LENGTH);
}

export function qrText(code: string): string {
  return `${QR_PREFIX}${code}`;
}

/**
 * A family code from whatever the tablet read: a camera scan, a handheld
 * scanner typing into the page, or somebody typing it off a card.
 */
export function readScan(raw: string): string | null {
  const text = raw.trim();
  const body = text.toLowerCase().startsWith(QR_PREFIX) ? text.slice(QR_PREFIX.length) : text;
  const code = normalizeCode(body);
  return code.length === FAMILY_CODE_LENGTH ? code : null;
}

/**
 * A phone number as something to compare: its last nine digits.
 *
 * Numbers are stored as their owners typed them — `07700 900123`,
 * `+44 7700 900123` — and typed at the tablet any way at all. The last nine
 * digits are the same in every one of those, and long enough that two
 * families in one church never share them. Fewer than nine typed is not a
 * number yet, and is never looked up.
 */
export const PHONE_DIGITS = 9;
export function phoneKey(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length >= PHONE_DIGITS ? digits.slice(-PHONE_DIGITS) : null;
}

export type TicketBody = { kioskId: string; householdId: string; broughtById: string | null };

function base64url(text: string): string {
  return Buffer.from(text, "utf8").toString("base64url");
}

function signature(secret: string, body: string): string {
  return createHmac("sha256", secret).update(`kiosk-ticket:${body}`).digest("base64url");
}

/** A ticket for the family a lookup found: good on this tablet, for a few minutes. */
export function signTicket(secret: string, body: TicketBody, now: Date = new Date()): string {
  const payload = base64url(JSON.stringify({ ...body, exp: now.getTime() + TICKET_MINUTES * 60_000 }));
  return `${payload}.${signature(secret, payload)}`;
}

/** The family a ticket names, if it's genuine, this tablet's and in date. */
export function readTicket(secret: string, ticket: string, kioskId: string, now: Date = new Date()): TicketBody | null {
  const [payload, sig, extra] = ticket.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const expected = Buffer.from(signature(secret, payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  let body: unknown;
  try {
    body = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!body || typeof body !== "object") return null;
  const { kioskId: forKiosk, householdId, broughtById, exp } = body as Record<string, unknown>;
  if (forKiosk !== kioskId || typeof householdId !== "string" || typeof exp !== "number") return null;
  if (exp < now.getTime()) return null;
  return { kioskId, householdId, broughtById: typeof broughtById === "string" ? broughtById : null };
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

export type RoomChoice = { id: string; name: string; room: string | null; note: string | null };

export type ChildChoice =
  /** Already signed in today, and not collected yet. */
  | { state: "in"; sessionId: string; where: string }
  /** One or more rooms fit; `pick` is chosen for them when only one does. */
  | { state: "choose"; rooms: RoomChoice[]; pick: string | null }
  /** No room today fits them: the desk will sort it out. */
  | { state: "none"; reason: string };

/**
 * Which of today's rooms a child may go into from the tablet.
 *
 * A room whose ages don't fit isn't offered. A child with no birthday on file
 * is offered every open room, with the desk's own note, because refusing them
 * at the door helps nobody; where more than one room would take them, the
 * family chooses.
 */
export function choicesFor(
  sessions: readonly Session[],
  child: { dateOfBirth: IsoDate | null },
  openRecord: { sessionId: string } | null,
  today: IsoDate,
): ChildChoice {
  if (openRecord) {
    const session = sessions.find((row) => row.id === openRecord.sessionId);
    return { state: "in", sessionId: openRecord.sessionId, where: session ? where(session) : "a room" };
  }
  const open = sessions.filter((session) => !session.closedAt && session.date === today);
  if (open.length === 0) return { state: "none", reason: "No rooms are open right now." };
  const rooms: RoomChoice[] = [];
  let refusal: string | null = null;
  for (const session of open) {
    const fits = eligibility(session, child.dateOfBirth, today);
    if (fits.ok) rooms.push({ id: session.id, name: session.name, room: session.room, note: fits.note ?? null });
    else refusal ??= fits.reason;
  }
  if (rooms.length === 0) {
    return { state: "none", reason: open.length === 1 && refusal ? `${refusal} Please ask at the desk.` : "None of today's rooms are for their age. Please ask at the desk." };
  }
  return { state: "choose", rooms, pick: rooms.length === 1 ? rooms[0].id : null };
}

export function where(session: { name: string; room: string | null }): string {
  return session.room ? `${session.name}, ${session.room}` : session.name;
}

export type ChildLabel = {
  name: string;
  where: string;
  code: string;
  /** There is a medical note on the register. The note itself never prints. */
  flag: boolean;
  date: string;
};

export type PickupSlip = {
  code: string;
  names: string[];
  where: string;
  date: string;
  /** The code comes up on the screen in church when they're wanted. */
  screen: boolean;
};

export type CheckedIn = {
  name: string;
  session: { id: string; name: string; room: string | null };
  code: string;
  medical: boolean;
};

/**
 * What the printer prints for one family: a label per child, and a slip per
 * room for whoever brought them. Codes are per family per room, so siblings in
 * one room share a slip and siblings in two rooms get two.
 */
export function labelsFor(children: readonly CheckedIn[], today: IsoDate, callsOn: boolean) {
  const date = formatIsoDate(today);
  const labels: ChildLabel[] = children.map((child) => ({
    name: firstName(child.name),
    where: where(child.session),
    code: child.code,
    flag: child.medical,
    date,
  }));
  const slips = new Map<string, PickupSlip>();
  for (const child of children) {
    const slip = slips.get(child.session.id);
    if (slip) slip.names.push(firstName(child.name));
    else slips.set(child.session.id, { code: child.code, names: [firstName(child.name)], where: where(child.session), date, screen: callsOn });
  }
  return { labels, slips: [...slips.values()] };
}

/** The CSS page size for a stock: a label is a page to the printer. */
export function pageCss(stock: LabelStock): string {
  const { width, height } = LABEL_STOCKS[stock];
  return `@page { size: ${width}mm ${height}mm; margin: 0; }`;
}
