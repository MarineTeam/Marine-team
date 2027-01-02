import type { Prisma, SignupKind, User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { fromIsoDate, toIsoDate, todayIso, addIsoDays, type IsoDate } from "@/lib/dates";
import { prisma, type PrismaTransaction } from "@/lib/db";
import { hasCapability } from "@/lib/permissions";
import { notifySubscribers } from "@/lib/push";
import {
  canSeeDetails,
  checkSlots,
  cleanNote,
  isOpen,
  lastDayOf,
  reminderFor,
  shownName,
  signUpVerdict,
  slotsInOrder,
  withdrawVerdict,
  type SlotInput,
} from "@/lib/signups";
import { uniqueSlug } from "@/lib/slug";

/**
 * Sign-up sheets and meal trains — the part that touches the database. The
 * rules are in lib/signups.ts, and the one about delivery details is worth
 * reading before changing anything that returns a sheet.
 */

const iso = (date: Date | null): IsoDate | null => (date ? toIsoDate(date) : null);

/** Whether this user organises sheets, or keeps the people list: the "office" of lib/signups.ts. */
export async function managesSignups(user: User | null): Promise<boolean> {
  if (!user) return false;
  return (await hasCapability(user, "manage_signups")) || (await hasCapability(user, "manage_people"));
}

const slotSelect = {
  id: true,
  label: true,
  on: true,
  places: true,
  position: true,
  entries: {
    select: {
      id: true,
      userId: true,
      note: true,
      createdAt: true,
      user: { select: { displayName: true, name: true } },
    },
    orderBy: { createdAt: "asc" },
  },
} satisfies Prisma.SignupSlotSelect;

type SlotRow = Prisma.SignupSlotGetPayload<{ select: typeof slotSelect }>;

function stateOf(sheet: { published: boolean; closesAt: Date | null }, slots: readonly { on: Date | null }[]) {
  return {
    published: sheet.published,
    closesAt: sheet.closesAt,
    lastDay: lastDayOf(slots.map((slot) => ({ on: iso(slot.on) }))),
  };
}

/** The open sheets, for the members' list, with whether this person is on each. */
export async function openSheets(userId: string, today: IsoDate = todayIso()) {
  const sheets = await prisma.signupSheet.findMany({
    where: { published: true },
    orderBy: { createdAt: "desc" },
    select: {
      slug: true,
      title: true,
      description: true,
      kind: true,
      published: true,
      closesAt: true,
      slots: { select: { on: true, places: true, _count: { select: { entries: true } } } },
    },
  });
  const mine = new Set(
    (
      await prisma.signupEntry.findMany({
        where: { userId, slot: { sheet: { published: true } } },
        select: { slot: { select: { sheet: { select: { slug: true } } } } },
      })
    ).map((entry) => entry.slot.sheet.slug),
  );
  return sheets
    .map((sheet) => {
      const state = stateOf(sheet, sheet.slots);
      return {
        slug: sheet.slug,
        title: sheet.title,
        description: sheet.description,
        kind: sheet.kind,
        open: isOpen(state, today),
        lastDay: state.lastDay,
        firstDay: slotsInOrder(sheet.slots.map((slot, position) => ({ on: iso(slot.on), position })))[0]?.on ?? null,
        slots: sheet.slots.map((slot) => ({ places: slot.places, taken: slot._count.entries })),
        signedUp: mine.has(sheet.slug),
      };
    })
    .filter((sheet) => sheet.open || sheet.signedUp);
}

/**
 * One sheet as a member sees it. The delivery details are absent from the
 * result — not blank, absent — unless `canSeeDetails` says this person may
 * have them.
 */
export async function sheetPage(slug: string, user: User, today: IsoDate = todayIso()) {
  const sheet = await prisma.signupSheet.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      kind: true,
      published: true,
      closesAt: true,
      deliveryDetails: true,
      dietaryNotes: true,
      householdId: true,
      slots: { select: slotSelect },
    },
  });
  if (!sheet || !sheet.published) return null;

  const [manages, ofHousehold] = await Promise.all([
    managesSignups(user),
    sheet.householdId
      ? prisma.person
          .count({ where: { householdId: sheet.householdId, userId: user.id, deletedAt: null } })
          .then((count) => count > 0)
      : Promise.resolve(false),
  ]);

  const state = stateOf(sheet, sheet.slots);
  const open = isOpen(state, today);
  const holdsPlace = sheet.slots.some((slot) => slot.entries.some((entry) => entry.userId === user.id));
  const detailsVisible =
    (sheet.deliveryDetails || sheet.dietaryNotes) &&
    canSeeDetails({ manages, ofHousehold, holdsPlace, lastDay: state.lastDay, today });

  return {
    slug: sheet.slug,
    title: sheet.title,
    description: sheet.description,
    kind: sheet.kind,
    open,
    closesAt: sheet.closesAt?.toISOString() ?? null,
    lastDay: state.lastDay,
    holdsPlace,
    /** True when there are details this person isn't being shown. */
    detailsWithheld: Boolean((sheet.deliveryDetails || sheet.dietaryNotes) && !detailsVisible),
    ...(detailsVisible ? { details: { delivery: sheet.deliveryDetails, dietary: sheet.dietaryNotes } } : {}),
    slots: slotsInOrder(sheet.slots.map((slot) => presentSlot(slot, user.id, open, today))),
  };
}

function presentSlot(slot: SlotRow, userId: string, open: boolean, today: IsoDate) {
  const on = iso(slot.on);
  const mine = slot.entries.find((entry) => entry.userId === userId) ?? null;
  const taken = slot.entries.length;
  return {
    id: slot.id,
    label: slot.label,
    on,
    position: slot.position,
    places: slot.places,
    taken,
    people: slot.entries.map((entry) => ({
      name: shownName(entry.user),
      note: entry.note,
      you: entry.userId === userId,
    })),
    mine: mine ? { note: mine.note } : null,
    canTake: !mine && signUpVerdict({ open, slotOn: on, places: slot.places, taken, alreadyIn: false, today }).ok,
    canLeave: Boolean(mine) && withdrawVerdict({ open, slotOn: on, today }).ok,
  };
}

async function lockSlot(tx: PrismaTransaction, sheetSlug: string, slotId: string) {
  await tx.$queryRaw`SELECT "id" FROM "SignupSlot" WHERE "id" = ${slotId} FOR UPDATE`;
  const slot = await tx.signupSlot.findUnique({
    where: { id: slotId },
    select: {
      id: true,
      on: true,
      places: true,
      sheet: { select: { slug: true, published: true, closesAt: true, slots: { select: { on: true } } } },
      _count: { select: { entries: true } },
    },
  });
  if (!slot || slot.sheet.slug !== sheetSlug || !slot.sheet.published) {
    throw new ApiError(404, "not_found", "That slot isn't on this sheet any more.");
  }
  return slot;
}

/**
 * Takes a place, or changes what somebody said they'd bring. The slot's row is
 * locked for the count, so two people can't both be given the last place.
 */
export async function takePlace(sheetSlug: string, slotId: string, userId: string, note: string | null | undefined) {
  const today = todayIso();
  return prisma.$transaction(async (tx) => {
    const slot = await lockSlot(tx, sheetSlug, slotId);
    const existing = await tx.signupEntry.findUnique({ where: { slotId_userId: { slotId, userId } } });
    const verdict = signUpVerdict({
      open: isOpen(stateOf(slot.sheet, slot.sheet.slots), today),
      slotOn: iso(slot.on),
      places: slot.places,
      taken: slot._count.entries,
      alreadyIn: Boolean(existing),
      today,
    });
    if (!verdict.ok) throw new ApiError(409, verdict.reason, verdict.message);
    const cleaned = cleanNote(note);
    if (existing) {
      return tx.signupEntry.update({ where: { id: existing.id }, data: { note: cleaned } });
    }
    return tx.signupEntry.create({ data: { slotId, userId, note: cleaned } });
  });
}

export async function leavePlace(sheetSlug: string, slotId: string, userId: string) {
  const today = todayIso();
  await prisma.$transaction(async (tx) => {
    const slot = await lockSlot(tx, sheetSlug, slotId);
    const verdict = withdrawVerdict({
      open: isOpen(stateOf(slot.sheet, slot.sheet.slots), today),
      slotOn: iso(slot.on),
      today,
    });
    if (!verdict.ok) throw new ApiError(409, verdict.reason, verdict.message);
    await tx.signupEntry.deleteMany({ where: { slotId, userId } });
  });
}

// ---------------------------------------------------------------------------
// For whoever runs the sheets

export async function listSheetsForAdmin(today: IsoDate = todayIso()) {
  const sheets = await prisma.signupSheet.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      kind: true,
      published: true,
      closesAt: true,
      household: { select: { name: true } },
      slots: { select: { on: true, places: true, _count: { select: { entries: true } } } },
    },
  });
  return sheets.map((sheet) => {
    const state = stateOf(sheet, sheet.slots);
    return {
      id: sheet.id,
      slug: sheet.slug,
      title: sheet.title,
      kind: sheet.kind,
      published: sheet.published,
      open: isOpen(state, today),
      household: sheet.household?.name ?? null,
      lastDay: state.lastDay,
      slots: sheet.slots.map((slot) => ({ places: slot.places, taken: slot._count.entries })),
    };
  });
}

export async function createSheet(input: {
  title: string;
  kind: SignupKind;
  householdId?: string | null;
  followUpId?: string | null;
  createdByEmail: string;
}) {
  const taken = await prisma.signupSheet.findMany({ select: { slug: true } });
  const slug = uniqueSlug(
    input.title,
    taken.map((row) => row.slug),
    input.kind === "MEAL_TRAIN" ? "meals" : "sign-up",
  );
  let householdId = input.householdId ?? null;
  const followUpId = input.followUpId ?? null;
  if (followUpId) {
    const followUp = await prisma.followUp.findUnique({ where: { id: followUpId }, select: { householdId: true } });
    if (!followUp) throw new ApiError(404, "not_found", "That follow-up no longer exists.");
    householdId ??= followUp.householdId;
  }
  if (householdId && !(await prisma.household.findUnique({ where: { id: householdId }, select: { id: true } }))) {
    throw new ApiError(404, "not_found", "That household no longer exists.");
  }
  return prisma.signupSheet.create({
    data: {
      slug,
      title: input.title,
      kind: input.kind,
      householdId,
      followUpId,
      createdByEmail: input.createdByEmail,
    },
    select: { id: true, slug: true, title: true },
  });
}

/**
 * Everything about one sheet, for its organiser: the details, and every
 * name with what they said.
 */
export async function sheetForAdmin(id: string) {
  const sheet = await prisma.signupSheet.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      kind: true,
      published: true,
      closesAt: true,
      deliveryDetails: true,
      dietaryNotes: true,
      household: { select: { id: true, name: true } },
      followUp: { select: { id: true, title: true } },
      slots: {
        select: {
          id: true,
          label: true,
          on: true,
          places: true,
          position: true,
          entries: {
            select: {
              id: true,
              note: true,
              createdAt: true,
              user: { select: { displayName: true, name: true, email: true } },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });
  if (!sheet) return null;
  return {
    ...sheet,
    closesAt: sheet.closesAt?.toISOString() ?? null,
    slots: slotsInOrder(
      sheet.slots.map((slot) => ({
        id: slot.id,
        label: slot.label,
        on: iso(slot.on),
        places: slot.places,
        position: slot.position,
        entries: slot.entries.map((entry) => ({
          id: entry.id,
          name: shownName(entry.user),
          email: entry.user.email,
          note: entry.note,
        })),
      })),
    ),
  };
}

/** The household's address, for pre-filling a meal train's details. The office only — the caller checks. */
export async function householdAddress(householdId: string): Promise<string | null> {
  const household = await prisma.household.findUnique({ where: { id: householdId }, select: { address: true } });
  return household?.address ?? null;
}

export type SheetUpdate = {
  title?: string;
  description?: string | null;
  deliveryDetails?: string | null;
  dietaryNotes?: string | null;
  closesAt?: Date | null;
  published?: boolean;
  slots?: SlotInput[];
};

/**
 * Saves a sheet. Slots are matched by id: one that keeps its id keeps the
 * people in it; one that is missing is deleted, which is refused while
 * anybody holds a place in it. Returns whether this save is the one that
 * published it, so the caller can tell members.
 */
export async function updateSheet(id: string, input: SheetUpdate): Promise<{ justPublished: boolean }> {
  return prisma.$transaction(async (tx) => {
    const sheet = await tx.signupSheet.findUnique({
      where: { id },
      select: {
        kind: true,
        published: true,
        slots: { select: { id: true, _count: { select: { entries: true } } } },
      },
    });
    if (!sheet) throw new ApiError(404, "not_found", "That sheet no longer exists.");

    if (input.slots) {
      const taken = new Map(sheet.slots.map((slot) => [slot.id, slot._count.entries]));
      const checked = checkSlots(input.slots, sheet.kind, taken);
      if (!checked.ok) {
        throw new ApiError(400, "bad_slots", checked.problems[0].message, { problems: checked.problems });
      }
      const keep = new Set(checked.slots.flatMap((slot) => (slot.id ? [slot.id] : [])));
      const unknown = [...keep].filter((slotId) => !taken.has(slotId));
      if (unknown.length > 0) throw new ApiError(400, "bad_slots", "A slot on this page belongs to another sheet.");
      const dropped = sheet.slots.filter((slot) => !keep.has(slot.id));
      const occupied = dropped.filter((slot) => slot._count.entries > 0);
      if (occupied.length > 0) {
        throw new ApiError(
          409,
          "slot_in_use",
          "People have places in a slot you removed. Take their names off first, so they're told.",
        );
      }
      if (dropped.length > 0) await tx.signupSlot.deleteMany({ where: { id: { in: dropped.map((slot) => slot.id) } } });
      for (const [position, slot] of checked.slots.entries()) {
        const data = { label: slot.label, on: slot.on ? fromIsoDate(slot.on) : null, places: slot.places, position };
        if (slot.id) await tx.signupSlot.update({ where: { id: slot.id }, data });
        else await tx.signupSlot.create({ data: { ...data, sheetId: id } });
      }
    }

    const slotCount = await tx.signupSlot.count({ where: { sheetId: id } });
    if (input.published && slotCount === 0) {
      throw new ApiError(400, "no_slots", "Add at least one slot before publishing.");
    }

    await tx.signupSheet.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.deliveryDetails !== undefined ? { deliveryDetails: input.deliveryDetails } : {}),
        ...(input.dietaryNotes !== undefined ? { dietaryNotes: input.dietaryNotes } : {}),
        ...(input.closesAt !== undefined ? { closesAt: input.closesAt } : {}),
        ...(input.published !== undefined ? { published: input.published } : {}),
      },
    });
    return { justPublished: Boolean(input.published && !sheet.published) };
  });
}

/** Tells every member a sheet is up. Only ever on the save that publishes it, and only when asked. */
export async function announceSheet(id: string) {
  const sheet = await prisma.signupSheet.findUnique({ where: { id }, select: { slug: true, title: true, kind: true } });
  if (!sheet) return;
  await notifySubscribers({
    title: sheet.kind === "MEAL_TRAIN" ? `Can you bring a meal? ${sheet.title}` : `Sign-up sheet: ${sheet.title}`,
    body: "Put your name down for a slot.",
    url: `/signups/${sheet.slug}`,
  });
}

export async function deleteSheet(id: string) {
  await prisma.signupSheet.delete({ where: { id } });
}

/** Takes somebody off a slot, and tells them — nobody should find out by turning up. */
export async function removeEntry(sheetId: string, entryId: string) {
  const entry = await prisma.signupEntry.findUnique({
    where: { id: entryId },
    select: {
      id: true,
      userId: true,
      slot: { select: { label: true, on: true, sheet: { select: { id: true, title: true, slug: true } } } },
    },
  });
  if (!entry || entry.slot.sheet.id !== sheetId) throw new ApiError(404, "not_found", "That name isn't on this sheet.");
  await prisma.signupEntry.delete({ where: { id: entry.id } });
  const day = entry.slot.on ? ` on ${toIsoDate(entry.slot.on)}` : "";
  await notifySubscribers(
    {
      title: `You've been taken off: ${entry.slot.sheet.title}`,
      body: `Whoever runs the sheet took your name off "${entry.slot.label}"${day}. You don't need to do anything.`,
      url: `/signups/${entry.slot.sheet.slug}`,
    },
    [entry.userId],
  );
  return entry;
}

/**
 * The reminder the day before. Each entry is claimed — `remindedAt` set where
 * it was null — before anything is sent, so a second run of the job, or two
 * running at once, sends nothing twice.
 */
export async function sendSignupReminders(today: IsoDate = todayIso()): Promise<{ reminded: number }> {
  const tomorrow = fromIsoDate(addIsoDays(today, 1));
  const due = await prisma.signupEntry.findMany({
    where: { remindedAt: null, slot: { on: tomorrow, sheet: { published: true } } },
    select: {
      id: true,
      userId: true,
      note: true,
      slot: { select: { label: true, sheet: { select: { title: true, slug: true, kind: true } } } },
    },
  });
  let reminded = 0;
  for (const entry of due) {
    const claimed = await prisma.signupEntry.updateMany({
      where: { id: entry.id, remindedAt: null },
      data: { remindedAt: new Date() },
    });
    if (claimed.count === 0) continue;
    const message = reminderFor({
      sheetTitle: entry.slot.sheet.title,
      slotLabel: entry.slot.label,
      kind: entry.slot.sheet.kind,
      note: entry.note,
    });
    await notifySubscribers({ ...message, url: `/signups/${entry.slot.sheet.slug}` }, [entry.userId]);
    reminded += 1;
  }
  return { reminded };
}
