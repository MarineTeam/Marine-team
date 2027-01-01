import type { ImportKind, User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import type { CapabilityKey } from "@/lib/capabilities";
import {
  countRows,
  mapColumns,
  membershipKey,
  parseCsv,
  planGifts,
  planMembership,
  planPeople,
  type GiftRow,
  type MembershipRow,
  type PersonRow,
  type PlannedRow,
} from "@/lib/csv-import";
import { prisma } from "@/lib/db";
import { normalizeName } from "@/lib/names";
import { hasCapability } from "@/lib/permissions";

/**
 * CSV imports against the database: previewing, running and undoing them.
 * The rules — parsing, matching, what counts as a problem — are in
 * lib/csv-import.ts.
 */

/** Who may import what: the people who keep those records by hand. */
export const IMPORT_CAPABILITY: Record<ImportKind, CapabilityKey> = {
  PEOPLE: "manage_people",
  MEMBERSHIP: "manage_people",
  GIFTS: "manage_giving",
};

export async function ensureCanImport(user: User, kind: ImportKind): Promise<void> {
  if (!(await hasCapability(user, IMPORT_CAPABILITY[kind]))) {
    throw new ApiError(403, "forbidden", "You don't have access to that kind of import.");
  }
}

export async function importableKinds(user: User): Promise<ImportKind[]> {
  const kinds: ImportKind[] = ["PEOPLE", "GIFTS", "MEMBERSHIP"];
  const allowed = await Promise.all(kinds.map((kind) => hasCapability(user, IMPORT_CAPABILITY[kind])));
  return kinds.filter((_, index) => allowed[index]);
}

type Plan =
  | { kind: "PEOPLE"; rows: PlannedRow<PersonRow>[] }
  | { kind: "GIFTS"; rows: PlannedRow<GiftRow>[] }
  | { kind: "MEMBERSHIP"; rows: PlannedRow<MembershipRow>[] };

/**
 * A file read, matched against what's on file, and planned row by row —
 * the same work for the preview and for the real thing, so what was shown is
 * what happens. The real run plans again rather than trusting the preview the
 * browser saw.
 */
async function plan(kind: ImportKind, text: string) {
  const csv = parseCsv(text);
  if ("error" in csv) throw new ApiError(400, "unreadable", csv.error);
  const { map, missing, ignored } = mapColumns(kind, csv.header);
  if (missing.length > 0) throw new ApiError(400, "missing_columns", `The file needs a column for ${missing.join(" and ")}.`);

  const people = async () =>
    new Map(
      (await prisma.person.findMany({ where: { deletedAt: null }, select: { id: true, normalizedName: true } })).map((person) => [
        person.normalizedName,
        person.id,
      ]),
    );

  let planned: Plan;
  if (kind === "PEOPLE") {
    const existing = await prisma.person.findMany({ select: { normalizedName: true } });
    planned = { kind, rows: planPeople(csv.rows, map, new Set(existing.map((person) => person.normalizedName))) };
  } else if (kind === "GIFTS") {
    const [funds, byName, refs] = await Promise.all([
      prisma.givingFund.findMany({ select: { id: true, name: true, slug: true } }),
      people(),
      prisma.gift.findMany({ where: { externalId: { startsWith: "import:" } }, select: { externalId: true } }),
    ]);
    const fundMap = new Map<string, string>();
    for (const fund of funds) {
      fundMap.set(normalizeName(fund.name), fund.id);
      fundMap.set(normalizeName(fund.slug), fund.id);
    }
    planned = {
      kind,
      rows: planGifts(csv.rows, map, {
        funds: fundMap,
        people: byName,
        references: new Set(refs.flatMap((gift) => (gift.externalId ? [gift.externalId] : []))),
      }),
    };
  } else {
    const [byName, recorded] = await Promise.all([
      people(),
      prisma.membershipEvent.findMany({ select: { personId: true, change: true, on: true } }),
    ]);
    planned = {
      kind,
      rows: planMembership(csv.rows, map, {
        people: byName,
        recorded: new Set(recorded.map((event) => membershipKey(event.personId, event.change, event.on))),
      }),
    };
  }

  const columns = Object.fromEntries(Object.entries(map).map(([key, index]) => [key, csv.header[index]]));
  const warnings: string[] = [];
  if (kind === "GIFTS" && map.reference === undefined) {
    warnings.push("There's no reference column, so importing this same file twice would record these gifts twice.");
  }
  if (ignored.length > 0) warnings.push(`Not read: ${ignored.join(", ")}.`);
  return { planned, columns, warnings, rowCount: csv.rows.length };
}

/** What an import would do, without doing any of it. */
export async function previewImport(kind: ImportKind, text: string) {
  const { planned, columns, warnings, rowCount } = await plan(kind, text);
  const rows = planned.rows as PlannedRow<unknown>[];
  return {
    columns,
    warnings,
    rowCount,
    counts: countRows(rows),
    // Problems first, so a long file's one bad row is the first thing seen.
    rows: [...rows.filter((row) => row.status === "error"), ...rows.filter((row) => row.status !== "error")]
      .slice(0, 300)
      .map(({ line, status, message, summary }) => ({ line, status, message, summary })),
  };
}

/**
 * Runs an import: everything or nothing, in one transaction.
 *
 * A file with any problem imports nothing — the preview said what to fix.
 * Rows that matched something already here are counted and left alone.
 */
export async function runImport(kind: ImportKind, text: string, filename: string | null, user: User) {
  const { planned, rowCount } = await plan(kind, text);
  const counts = countRows(planned.rows as PlannedRow<unknown>[]);
  if (counts.error > 0) {
    throw new ApiError(400, "has_problems", `${counts.error} row${counts.error === 1 ? " has a problem" : "s have problems"} — fix ${counts.error === 1 ? "it" : "them"} and try again. Nothing was imported.`);
  }
  if (counts.create === 0) throw new ApiError(400, "nothing_new", "Everything in that file is already here. Nothing was imported.");

  const batch = await prisma.$transaction(
    async (tx) => {
      const created = await tx.importBatch.create({
        data: { kind, filename, rows: rowCount, created: counts.create, skipped: counts.exists, byEmail: user.email },
      });
      const importBatchId = created.id;

      if (planned.kind === "PEOPLE") {
        const toCreate = planned.rows.flatMap((row) => (row.status === "create" && row.value ? [row.value] : []));
        // One household per name in the file, given the first address its
        // members mention. Always new: a household has no unique name, and
        // joining an existing "Smith" family to these Smiths would be a guess.
        const households = new Map<string, string | null>();
        for (const person of toCreate) {
          if (person.household && !households.has(person.household)) households.set(person.household, person.address);
          if (person.household && !households.get(person.household) && person.address) households.set(person.household, person.address);
        }
        const madeHouseholds = await tx.household.createManyAndReturn({
          data: [...households].map(([name, address]) => ({ name, address, importBatchId })),
          select: { id: true, name: true },
        });
        const householdId = new Map(madeHouseholds.map((household) => [household.name, household.id]));
        await tx.person.createMany({
          data: toCreate.map((person) => ({
            normalizedName: person.normalizedName,
            displayName: person.displayName,
            householdId: person.household ? householdId.get(person.household) : null,
            householdRole: person.role,
            dateOfBirth: person.dateOfBirth,
            importBatchId,
          })),
        });
      } else if (planned.kind === "GIFTS") {
        await tx.gift.createMany({
          data: planned.rows.flatMap((row) =>
            row.status === "create" && row.value
              ? [{ ...row.value, status: "SETTLED" as const, recordedByEmail: user.email, importBatchId }]
              : [],
          ),
        });
      } else {
        await tx.membershipEvent.createMany({
          data: planned.rows.flatMap((row) =>
            row.status === "create" && row.value ? [{ ...row.value, recordedByEmail: user.email, importBatchId }] : [],
          ),
        });
      }
      return created;
    },
    // Within what a pooled connection allows: each kind is a statement or
    // two whatever the row count, so this is room, not a requirement.
    { timeout: 15_000 },
  );

  await logAudit(user.email, "create", "import", batch.id, `${kind}: ${counts.create} added, ${counts.exists} already here`);
  return { batchId: batch.id, created: counts.create, skipped: counts.exists };
}

/**
 * Why an import can't be undone any more, or null if it can.
 *
 * Undoing deletes what the import created, so it is refused once any of that
 * has been used: a person who has since been checked in, given a gift or put
 * on a rota; a household somebody has since joined; a gift already in a Gift
 * Aid claim. Deleting those would take something real with them.
 */
async function undoBlocker(batchId: string, kind: ImportKind): Promise<string | null> {
  if (kind === "GIFTS") {
    const claimed = await prisma.gift.count({ where: { importBatchId: batchId, giftAidClaimId: { not: null } } });
    return claimed > 0 ? `${claimed} of these gifts are in a Gift Aid claim.` : null;
  }
  if (kind === "MEMBERSHIP") return null;

  const people = { importBatchId: batchId };
  const households = await prisma.household.findMany({ where: { importBatchId: batchId }, select: { id: true } });
  const householdIds = households.map((household) => household.id);
  const [linked, gifts, roll, checkins, rotas, followUps, pledges, declarations, texts, joined] = await Promise.all([
    prisma.person.count({ where: { ...people, userId: { not: null } } }),
    // A people import creates no gifts, so every gift to these people or
    // households came from somewhere else.
    prisma.gift.count({ where: { OR: [{ giver: people }, { householdId: { in: householdIds } }] } }),
    prisma.membershipEvent.count({ where: { person: people } }),
    prisma.checkinRecord.count({ where: { OR: [{ child: people }, { broughtBy: people }, { releasedTo: people }] } }),
    prisma.calendarEventPerson.count({ where: { person: people } }),
    prisma.followUp.count({ where: { OR: [{ person: people }, { householdId: { in: householdIds } }] } }),
    prisma.pledge.count({ where: { OR: [{ person: people }, { householdId: { in: householdIds } }] } }),
    prisma.giftAidDeclaration.count({ where: { person: people } }),
    prisma.smsMessage.count({ where: { person: people } }),
    // Spelled out with the null case, not as NOT { importBatchId: batchId }:
    // in SQL that comparison is unknown for somebody typed in by hand (whose
    // batch is null), so exactly the people who matter would be missed.
    prisma.person.count({
      where: { householdId: { in: householdIds }, OR: [{ importBatchId: null }, { importBatchId: { not: batchId } }] },
    }),
  ]);
  const uses = [
    [linked, "linked to an account"],
    [gifts, "given gifts"],
    [roll, "on the membership roll"],
    [checkins, "in check-in records"],
    [rotas, "on a rota"],
    [followUps, "in follow-ups"],
    [pledges, "in pledges"],
    [declarations, "in Gift Aid declarations"],
    [texts, "in text messages"],
    [joined, "joined to these households by somebody else"],
  ].filter(([count]) => (count as number) > 0);
  if (uses.length === 0) return null;
  return `These people have been used since: ${uses.map(([count, what]) => `${count} ${what}`).join(", ")}. Undoing would take that with them.`;
}

/** Deletes what an import created — all of it, and only it. */
export async function undoImport(batchId: string, user: User) {
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) throw new ApiError(404, "not_found", "Not found");
  await ensureCanImport(user, batch.kind);
  if (batch.undoneAt) throw new ApiError(400, "already_undone", "That import has already been undone.");
  const blocker = await undoBlocker(batchId, batch.kind);
  if (blocker) throw new ApiError(409, "in_use", blocker);

  const [first, second] = await prisma.$transaction([
    batch.kind === "PEOPLE"
      ? prisma.person.deleteMany({ where: { importBatchId: batchId } })
      : batch.kind === "GIFTS"
        ? prisma.gift.deleteMany({ where: { importBatchId: batchId } })
        : prisma.membershipEvent.deleteMany({ where: { importBatchId: batchId } }),
    prisma.household.deleteMany({ where: { importBatchId: batchId } }),
    prisma.importBatch.update({ where: { id: batchId }, data: { undoneAt: new Date(), undoneByEmail: user.email } }),
  ]);
  const removed = first.count + second.count;
  await logAudit(user.email, "delete", "import", batchId, `undone: ${removed} removed`);
  return { removed };
}

export async function importHistory(kinds: ImportKind[]) {
  return prisma.importBatch.findMany({ where: { kind: { in: kinds } }, orderBy: { createdAt: "desc" }, take: 30 });
}
