import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import type { CheckinKiosk, User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { getBranding } from "@/lib/branding";
import type { Session } from "@/lib/checkin";
import { checkIn } from "@/lib/checkin-query";
import {
  DEFAULT_STOCK,
  LOOKUPS_PER_MINUTE,
  SETUP_MINUTES,
  choicesFor,
  familyCodeFromBytes,
  firstName,
  hashSecret,
  isLabelStock,
  labelsFor,
  phoneKey,
  qrText,
  readScan,
  readSetupCode,
  readTicket,
  setupCodeFromBytes,
  signTicket,
  where,
  type CheckedIn,
  type LabelStock,
} from "@/lib/checkin-kiosk";
import { prisma } from "@/lib/db";
import { fromIsoDate, toIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * Self check-in, against the database. The rules are in checkin-kiosk.ts and,
 * for whether a child may go into a room at all, in checkin.ts: every child
 * goes through the desk's own `checkIn`, so the tablet can't do anything the
 * desk wouldn't.
 *
 * Medical notes are read here for one thing — whether a child has one, so the
 * label can say "see the register" — and never returned.
 */

function ticketSecret(): string {
  return process.env.AUTH0_SECRET || "checkin";
}

function stockOf(kiosk: { labelStock: string }): LabelStock {
  return isLabelStock(kiosk.labelStock) ? kiosk.labelStock : DEFAULT_STOCK;
}

// --------------------------------------------------------------- admin --

function kioskView(row: CheckinKiosk, now = new Date()) {
  return {
    id: row.id,
    name: row.name,
    labelStock: stockOf(row),
    linked: Boolean(row.tokenHash) && !row.revokedAt,
    linkedAt: row.linkedAt?.toISOString() ?? null,
    lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
    setupPending: Boolean(row.setupCodeHash && row.setupExpiresAt && row.setupExpiresAt > now),
    setupExpiresAt: row.setupExpiresAt && row.setupExpiresAt > now ? row.setupExpiresAt.toISOString() : null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

export async function listKiosks() {
  const rows = await prisma.checkinKiosk.findMany({ orderBy: [{ revokedAt: { sort: "desc", nulls: "first" } }, { name: "asc" }] });
  return rows.map((row) => kioskView(row));
}

function newSetup(now: Date) {
  const code = setupCodeFromBytes(randomBytes(SETUP_LENGTH_BYTES));
  return {
    code,
    data: { setupCodeHash: hashSecret(code.replace("-", "")), setupExpiresAt: new Date(now.getTime() + SETUP_MINUTES * 60_000) },
  };
}
const SETUP_LENGTH_BYTES = 8;

/** Adds a tablet, and the setup code to type on it — shown once. */
export async function createKiosk(input: { name: string; labelStock: LabelStock }, byEmail: string, now = new Date()) {
  const setup = newSetup(now);
  const row = await prisma.checkinKiosk.create({
    data: { name: input.name.trim(), labelStock: input.labelStock, createdByEmail: byEmail, ...setup.data },
  });
  await logAudit(byEmail, "create", "checkin-kiosk", row.id, `added tablet ${row.name}`);
  return { kiosk: kioskView(row, now), setupCode: setup.code };
}

async function kioskRow(id: string) {
  const row = await prisma.checkinKiosk.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "not_found", "That tablet is gone.");
  return row;
}

/**
 * Changes a tablet's name or label stock, or makes a new setup code for it —
 * a tablet that was reset, or a code nobody typed in time. A signed-out tablet
 * stays signed out: add it again.
 */
export async function updateKiosk(
  id: string,
  input: { name?: string; labelStock?: LabelStock; newCode?: boolean },
  byEmail: string,
  now = new Date(),
) {
  const row = await kioskRow(id);
  if (row.revokedAt) throw new ApiError(409, "revoked", "That tablet was signed out. Add it again.");
  const setup = input.newCode ? newSetup(now) : null;
  const updated = await prisma.checkinKiosk.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.labelStock !== undefined ? { labelStock: input.labelStock } : {}),
      ...(setup ? setup.data : {}),
    },
  });
  if (setup) await logAudit(byEmail, "update", "checkin-kiosk", id, `new setup code for ${updated.name}`);
  return { kiosk: kioskView(updated, now), setupCode: setup?.code ?? null };
}

/** Signs a tablet out for good: its secret stops working at once. */
export async function revokeKiosk(id: string, byEmail: string) {
  const row = await kioskRow(id);
  if (row.revokedAt) return kioskView(row);
  const updated = await prisma.checkinKiosk.update({
    where: { id },
    data: { revokedAt: new Date(), tokenHash: null, setupCodeHash: null, setupExpiresAt: null },
  });
  await logAudit(byEmail, "update", "checkin-kiosk", id, `signed out tablet ${row.name}`);
  return kioskView(updated);
}

// ------------------------------------------------------- on the tablet --

/**
 * Sets a tablet up from the code it was given, once. The code is spent in the
 * same statement that checks it, so two tablets typing it at once can't both
 * get in.
 */
export async function linkKiosk(rawCode: string, now = new Date()) {
  const code = readSetupCode(rawCode);
  if (!code) throw new ApiError(400, "bad_code", "That isn't a setup code. It's eight letters and numbers.");
  const hash = hashSecret(code);
  const token = randomBytes(32).toString("base64url");
  const { count } = await prisma.checkinKiosk.updateMany({
    where: { setupCodeHash: hash, setupExpiresAt: { gt: now }, revokedAt: null },
    data: { setupCodeHash: null, setupExpiresAt: null, tokenHash: hashSecret(token), linkedAt: now, lastSeenAt: now },
  });
  if (count !== 1) throw new ApiError(400, "bad_code", "That code isn't right, or it has run out. Make a new one in admin.");
  const row = await prisma.checkinKiosk.findUnique({ where: { tokenHash: hashSecret(token) } });
  await logAudit("system", "update", "checkin-kiosk", row!.id, `tablet ${row!.name} set up`);
  return { token, name: row!.name };
}

/** The tablet holding this secret, if it's still signed in. */
export async function kioskByToken(token: string | undefined | null, now = new Date()) {
  if (!token) return null;
  const row = await prisma.checkinKiosk.findUnique({ where: { tokenHash: hashSecret(token) } });
  if (!row || row.revokedAt) return null;
  if (!row.lastSeenAt || now.getTime() - row.lastSeenAt.getTime() > 60_000) {
    await prisma.checkinKiosk.update({ where: { id: row.id }, data: { lastSeenAt: now } });
  }
  return row;
}

/** A tablet forgetting itself, from the tablet. */
export async function unlinkKiosk(kiosk: CheckinKiosk) {
  await prisma.checkinKiosk.update({ where: { id: kiosk.id }, data: { tokenHash: null } });
  await logAudit("system", "update", "checkin-kiosk", kiosk.id, `tablet ${kiosk.name} signed itself out`);
}

/**
 * Counts one lookup against the tablet's minute, in one statement — the same
 * shape as the API keys' limit, for the same reason: a read then a write lets
 * two lookups both see the twenty-ninth.
 */
async function countLookup(id: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ windowCount: number }[]>`
    UPDATE "CheckinKiosk"
    SET "windowStartedAt" = CASE
          WHEN "windowStartedAt" < now() - interval '1 minute' THEN now()
          ELSE "windowStartedAt" END,
        "windowCount" = CASE
          WHEN "windowStartedAt" < now() - interval '1 minute' THEN 1
          ELSE "windowCount" + 1 END
    WHERE "id" = ${id}
    RETURNING "windowCount"`;
  return rows[0]?.windowCount ?? 1;
}

async function todaysSessions(today: IsoDate): Promise<Session[]> {
  const rows = await prisma.checkinSession.findMany({
    where: { date: fromIsoDate(today), closedAt: null },
    select: { id: true, name: true, date: true, room: true, minAge: true, maxAge: true, closedAt: true },
    orderBy: { name: "asc" },
  });
  return rows.map((row) => ({ ...row, date: toIsoDate(row.date) }));
}

/** What the tablet needs to draw its start screen. */
export async function kioskState(kiosk: CheckinKiosk, today: IsoDate = todayIso()) {
  const [sessions, branding, callsOn] = await Promise.all([todaysSessions(today), getBranding(), isPluginEnabled("checkin-calls")]);
  return {
    name: kiosk.name,
    church: branding.name,
    labelStock: stockOf(kiosk),
    open: sessions.length > 0,
    rooms: sessions.map((session) => ({ id: session.id, name: session.name, room: session.room })),
    callsOn,
  };
}

const memberSelect = {
  id: true,
  displayName: true,
  householdRole: true,
  dateOfBirth: true,
  active: true,
  medicalNotes: true,
} as const;

/** One family as the tablet shows it: first names, and where each child can go. */
async function familyForTablet(
  kiosk: CheckinKiosk,
  householdId: string,
  broughtById: string | null,
  sessions: Session[],
  today: IsoDate,
) {
  const members = await prisma.person.findMany({
    where: { householdId, deletedAt: null, active: true, householdRole: "CHILD" },
    select: memberSelect,
    orderBy: { dateOfBirth: "asc" },
  });
  const records = await prisma.checkinRecord.findMany({
    where: { sessionId: { in: sessions.map((row) => row.id) }, childId: { in: members.map((row) => row.id) }, checkedOutAt: null },
    select: { childId: true, sessionId: true },
  });
  const grownUp = broughtById
    ? await prisma.person.findUnique({ where: { id: broughtById }, select: { displayName: true } })
    : null;
  return {
    ticket: signTicket(ticketSecret(), { kioskId: kiosk.id, householdId, broughtById }),
    hello: grownUp ? firstName(grownUp.displayName) : null,
    children: members.map((child) => ({
      id: child.id,
      name: firstName(child.displayName),
      choice: choicesFor(
        sessions,
        { dateOfBirth: child.dateOfBirth ? toIsoDate(child.dateOfBirth) : null },
        records.find((row) => row.childId === child.id) ?? null,
        today,
      ),
    })),
  };
}

/**
 * A family, from a scan or a phone number.
 *
 * Only answered on a day a room is open, and counted against the tablet's
 * minute. A phone number finds the households of adults who gave that number
 * themselves; it can find more than one, and the family chooses.
 */
export async function lookupFamily(
  kiosk: CheckinKiosk,
  input: { scan?: string | null; phone?: string | null },
  today: IsoDate = todayIso(),
) {
  const sessions = await todaysSessions(today);
  if (sessions.length === 0) throw new ApiError(409, "closed", "Check-in isn't open right now.");
  if ((await countLookup(kiosk.id)) > LOOKUPS_PER_MINUTE) {
    throw new ApiError(429, "slow_down", "Too many tries just now. Please wait a minute, or ask at the desk.");
  }

  let found: { householdId: string; broughtById: string | null }[] = [];
  if (input.scan) {
    const code = readScan(input.scan);
    if (!code) throw new ApiError(400, "bad_scan", "That isn't a family check-in code.");
    const household = await prisma.household.findUnique({ where: { checkinCode: code }, select: { id: true } });
    if (household) found = [{ householdId: household.id, broughtById: null }];
  } else {
    const key = phoneKey(input.phone);
    if (!key) throw new ApiError(400, "bad_phone", "Type the whole number, please.");
    const people = await prisma.$queryRaw<{ id: string; householdId: string }[]>`
      SELECT p."id", p."householdId"
      FROM "Person" p JOIN "User" u ON u."id" = p."userId"
      WHERE p."householdId" IS NOT NULL AND p."deletedAt" IS NULL AND p."active" AND p."householdRole" = 'ADULT'
        AND right(regexp_replace(coalesce(u."phone", ''), '\\D', '', 'g'), ${key.length}::int) = ${key}
      ORDER BY p."householdId"
      LIMIT 5`;
    const seen = new Set<string>();
    found = people
      .filter((row) => !seen.has(row.householdId) && seen.add(row.householdId))
      .map((row) => ({ householdId: row.householdId, broughtById: row.id }));
  }

  const families = [];
  for (const row of found) {
    const family = await familyForTablet(kiosk, row.householdId, row.broughtById, sessions, today);
    if (family.children.length > 0) families.push(family);
  }
  if (families.length === 0) {
    throw new ApiError(404, "no_family", input.scan
      ? "We couldn't find that code. It may have been replaced — please ask at the desk."
      : "We couldn't find a family with that number. Please ask at the desk.");
  }
  return { families };
}

async function readFamily(kiosk: CheckinKiosk, ticket: string) {
  const body = readTicket(ticketSecret(), ticket, kiosk.id);
  if (!body) throw new ApiError(409, "start_again", "That took a while. Please start again.");
  return body;
}

async function checkedInChild(sessionId: string, childId: string, code: string): Promise<CheckedIn> {
  const [session, child] = await Promise.all([
    prisma.checkinSession.findUniqueOrThrow({ where: { id: sessionId }, select: { id: true, name: true, room: true } }),
    prisma.person.findUniqueOrThrow({ where: { id: childId }, select: { displayName: true, medicalNotes: true } }),
  ]);
  return { name: child.displayName, session, code, medical: Boolean(child.medicalNotes?.trim()) };
}

/**
 * Signs the children a family picked into their rooms, one by one through the
 * desk's own `checkIn`. One child the desk refuses doesn't stop the others:
 * the family is told who went in and who needs the desk.
 */
export async function kioskCheckIn(
  kiosk: CheckinKiosk,
  input: { ticket: string; picks: { childId: string; sessionId: string }[] },
  today: IsoDate = todayIso(),
) {
  const family = await readFamily(kiosk, input.ticket);
  const children = await prisma.person.findMany({
    where: { id: { in: input.picks.map((pick) => pick.childId) }, householdId: family.householdId, deletedAt: null },
    select: { id: true, displayName: true },
  });
  const done: CheckedIn[] = [];
  const failed: { name: string; reason: string }[] = [];
  const picks = [...new Map(input.picks.map((pick) => [pick.childId, pick])).values()];
  for (const pick of picks) {
    const child = children.find((row) => row.id === pick.childId);
    if (!child) {
      failed.push({ name: "One child", reason: "isn't in this family. Please ask at the desk." });
      continue;
    }
    try {
      const result = await checkIn({
        sessionId: pick.sessionId,
        childId: child.id,
        broughtById: family.broughtById,
        byEmail: `kiosk: ${kiosk.name}`,
        today,
      });
      done.push(await checkedInChild(pick.sessionId, child.id, result.labels.pickup.code));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      failed.push({ name: firstName(child.displayName), reason: error.message });
    }
  }
  const callsOn = await isPluginEnabled("checkin-calls");
  return {
    done: done.map((child) => ({ name: firstName(child.name), where: where(child.session) })),
    failed,
    print: labelsFor(done, today, callsOn),
  };
}

/**
 * A child's label again, for a printer that jammed. Never the collection slip:
 * anybody who knows a family's number could print one. A lost slip is for the
 * desk.
 */
export async function kioskReprint(kiosk: CheckinKiosk, input: { ticket: string; childId: string }, today: IsoDate = todayIso()) {
  const family = await readFamily(kiosk, input.ticket);
  const record = await prisma.checkinRecord.findFirst({
    where: {
      childId: input.childId,
      checkedOutAt: null,
      child: { householdId: family.householdId },
      session: { date: fromIsoDate(today), closedAt: null },
    },
    select: { sessionId: true, securityCode: true },
  });
  if (!record) throw new ApiError(404, "not_in", "They aren't signed in today.");
  const child = await checkedInChild(record.sessionId, input.childId, record.securityCode);
  return { labels: labelsFor([child], today, false).labels };
}

// ------------------------------------------------------ a family's code --

async function svgDataUrl(text: string): Promise<string> {
  const svg = await QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

async function ensureCode(householdId: string, replace = false): Promise<string> {
  if (!replace) {
    const row = await prisma.household.findUnique({ where: { id: householdId }, select: { checkinCode: true } });
    if (row?.checkinCode) return row.checkinCode;
  }
  const code = familyCodeFromBytes(randomBytes(32));
  // Set only if still empty when not replacing, so two parents opening the
  // page at once end up showing the same code.
  const { count } = await prisma.household.updateMany({
    where: replace ? { id: householdId } : { id: householdId, checkinCode: null },
    data: { checkinCode: code },
  });
  if (count === 1) return code;
  const row = await prisma.household.findUniqueOrThrow({ where: { id: householdId }, select: { checkinCode: true } });
  return row.checkinCode!;
}

async function familyCard(householdId: string, replace = false) {
  const household = await prisma.household.findUniqueOrThrow({
    where: { id: householdId },
    select: {
      id: true,
      name: true,
      members: { where: { deletedAt: null, active: true, householdRole: "CHILD" }, select: { displayName: true }, orderBy: { dateOfBirth: "asc" } },
    },
  });
  const code = await ensureCode(householdId, replace);
  return {
    household: household.name,
    children: household.members.map((member) => firstName(member.displayName)),
    code,
    qr: await svgDataUrl(qrText(code)),
  };
}

/** The household a member may show a code for: theirs, as an adult of it. */
async function myHouseholdId(user: User): Promise<string | null> {
  const person = await prisma.person.findFirst({
    where: { userId: user.id, deletedAt: null, householdRole: "ADULT", householdId: { not: null } },
    select: { householdId: true },
  });
  return person?.householdId ?? null;
}

export async function hasFamilyCode(user: User): Promise<boolean> {
  const householdId = await myHouseholdId(user);
  if (!householdId) return false;
  return (await prisma.person.count({ where: { householdId, householdRole: "CHILD", deletedAt: null, active: true } })) > 0;
}

/** A member's family code, made the first time they look. */
export async function myFamilyCode(user: User) {
  const householdId = await myHouseholdId(user);
  if (!householdId) return null;
  return familyCard(householdId);
}

/** A new code, for a card that was lost or a screenshot that went round. */
export async function replaceMyFamilyCode(user: User) {
  const householdId = await myHouseholdId(user);
  if (!householdId) throw new ApiError(404, "no_household", "You aren't an adult of a household on the church's records.");
  const card = await familyCard(householdId, true);
  await logAudit(user.email, "update", "household", householdId, "replaced the family check-in code");
  return card;
}

/** A card for the desk to print, for a family without the app. */
export async function deskFamilyCard(householdId: string) {
  const exists = await prisma.household.findUnique({ where: { id: householdId }, select: { id: true } });
  if (!exists) throw new ApiError(404, "not_found", "That household is gone.");
  return familyCard(householdId);
}

/** Families with children, by anybody's name, for the desk to print a card for. */
export async function searchFamilies(query: string) {
  const text = query.trim();
  if (text.length < 2) return [];
  const rows = await prisma.household.findMany({
    where: {
      members: { some: { displayName: { contains: text, mode: "insensitive" }, deletedAt: null } },
      AND: { members: { some: { householdRole: "CHILD", deletedAt: null, active: true } } },
    },
    select: {
      id: true,
      name: true,
      checkinCode: true,
      members: { where: { deletedAt: null, active: true }, select: { displayName: true, householdRole: true } },
    },
    orderBy: { name: "asc" },
    take: 10,
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    children: row.members.filter((member) => member.householdRole === "CHILD").map((member) => member.displayName),
    adults: row.members.filter((member) => member.householdRole === "ADULT").map((member) => member.displayName),
    hasCode: Boolean(row.checkinCode),
  }));
}

