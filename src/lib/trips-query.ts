import { Prisma, type ClearanceKind, type GiftSource, type TripPlaceStatus, type User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { mayServe, type ClearanceRow } from "@/lib/clearance";
import { compareIsoDates, fromIsoDate, toIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import { prisma, type PrismaTransaction } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { formatMoney } from "@/lib/giving";
import { openCheckout, paymentsConfigured } from "@/lib/payments-api";
import { hasCapability } from "@/lib/permissions";
import { notifySubscribers } from "@/lib/push";
import { siteUrl } from "@/lib/seo";
import { slugify } from "@/lib/slug";
import {
  ageOn,
  ageProblem,
  agesLabel,
  clearanceDay,
  closesOn,
  contactsFrom,
  dateSpan,
  isOpen,
  leaderReason,
  leadersNeeded,
  missingFrom,
  payProblem,
  scheduleFor,
  standing,
  tripCheckoutForm,
  tripProblem,
  wipeDay,
  wipeDue,
  type Contact,
  type Instalment,
  type TripCheckout,
} from "@/lib/trips";

/**
 * The database side of youth trips. The rules are in lib/trips.ts.
 *
 * Three kinds of people see a trip. Whoever holds *Run youth trips* sees
 * everything. A leader going on it sees its register and emergency sheet —
 * the children's medical details and who to ring — but only while their
 * safeguarding clearances hold on the trip's last day. A parent sees their
 * own children's sign-ups and nothing of anybody else's.
 */

const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");

/** A lock per trip, so two sign-ups for the last place get one place and one waiting list. */
async function lockTrip(tx: PrismaTransaction, tripId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(720501, hashtext(${tripId}))`;
}

async function organiserIds(): Promise<string[]> {
  const rows = await prisma.user.findMany({
    where: {
      OR: [
        { role: "ADMIN" },
        { groupAssignments: { some: { categoryId: null, seriesId: null, group: { capabilities: { has: "run_trips" } } } } },
      ],
    },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

type TripRow = Prisma.TripGetPayload<{ include: { instalments: true } }>;

function planOf(trip: TripRow): Instalment[] {
  return trip.instalments
    .map((row) => ({ dueOn: toIsoDate(row.dueOn), amount: row.amount }))
    .sort((a, b) => compareIsoDates(a.dueOn, b.dueOn));
}

function dates(trip: { startsOn: Date; endsOn: Date; closesOn: Date | null; wipeAfterDays: number }) {
  return {
    startsOn: toIsoDate(trip.startsOn),
    endsOn: toIsoDate(trip.endsOn),
    closesOn: trip.closesOn ? toIsoDate(trip.closesOn) : null,
    wipeAfterDays: trip.wipeAfterDays,
  };
}

/** What everybody may know about a trip. */
function publicView(trip: TripRow, placed: number, today: IsoDate) {
  const d = dates(trip);
  return {
    id: trip.id,
    slug: trip.slug,
    title: trip.title,
    summary: trip.summary,
    description: trip.description,
    startsOn: d.startsOn,
    endsOn: d.endsOn,
    when: dateSpan(d.startsOn, d.endsOn),
    departs: trip.departs,
    returns: trip.returns,
    venue: trip.venue,
    ages: agesLabel(trip),
    minAge: trip.minAge,
    maxAge: trip.maxAge,
    price: trip.price,
    plan: planOf(trip),
    places: trip.places,
    placesLeft: trip.places === null ? null : Math.max(0, trip.places - placed),
    closesOn: closesOn(d),
    open: isOpen(d, today),
    consentText: trip.consentText,
  };
}

async function placedCounts(tripIds: string[]): Promise<Map<string, number>> {
  const rows = await prisma.tripSignup.groupBy({
    by: ["tripId"],
    where: { tripId: { in: tripIds }, status: "PLACE" },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.tripId, row._count._all]));
}

/** Trips that are up and not yet over, for /trips. */
export async function openTrips(now = new Date()) {
  const today = todayIso(undefined, now);
  const trips = await prisma.trip.findMany({
    where: { published: true, endsOn: { gte: fromIsoDate(today) } },
    include: { instalments: true },
    orderBy: { startsOn: "asc" },
  });
  const placed = await placedCounts(trips.map((trip) => trip.id));
  return trips.map((trip) => publicView(trip, placed.get(trip.id) ?? 0, today));
}

async function paidBySignup(signupIds: string[]): Promise<Map<string, number>> {
  if (signupIds.length === 0) return new Map();
  const rows = await prisma.tripPayment.findMany({
    where: { signupId: { in: signupIds } },
    select: { signupId: true, amount: true, refunded: true },
  });
  const paid = new Map<string, number>();
  for (const row of rows) paid.set(row.signupId as string, (paid.get(row.signupId as string) ?? 0) + row.amount - row.refunded);
  return paid;
}

function standingOf(trip: TripRow, signup: { amountDue: number; createdAt: Date; status: TripPlaceStatus }, paid: number, today: IsoDate) {
  const schedule = signup.status === "WITHDRAWN" ? [] : scheduleFor(planOf(trip), trip.price, signup.amountDue, toIsoDate(signup.createdAt));
  return { schedule, ...standing(schedule, paid, today) };
}

/** The children a parent can pick from their household. */
async function householdChildren(user: User) {
  const me = await prisma.person.findUnique({ where: { userId: user.id }, select: { householdId: true } });
  if (!me?.householdId) return [];
  const children = await prisma.person.findMany({
    where: { householdId: me.householdId, householdRole: "CHILD", active: true, deletedAt: null },
    select: { id: true, displayName: true, dateOfBirth: true, medicalNotes: true },
    orderBy: { displayName: "asc" },
  });
  return children.map((child) => ({
    id: child.id,
    name: child.displayName,
    dateOfBirth: child.dateOfBirth ? toIsoDate(child.dateOfBirth) : null,
    medicalNotes: child.medicalNotes,
  }));
}

function detailsOf(signup: {
  medical: string | null;
  medication: string | null;
  allergies: string | null;
  dietary: string | null;
  doctor: string | null;
  contacts: Prisma.JsonValue;
}) {
  return {
    medical: signup.medical,
    medication: signup.medication,
    allergies: signup.allergies,
    dietary: signup.dietary,
    doctor: signup.doctor,
    contacts: contactsFrom(signup.contacts),
  };
}

/** A parent's view of their own sign-ups for one trip. */
async function mineFor(trip: TripRow, user: User, today: IsoDate) {
  const signups = await prisma.tripSignup.findMany({
    where: { tripId: trip.id, parentId: user.id },
    include: { payments: { orderBy: { paidOn: "asc" } } },
    orderBy: { createdAt: "asc" },
  });
  const wiped = trip.detailsWipedAt !== null;
  return signups.map((signup) => {
    const paid = signup.payments.reduce((sum, row) => sum + row.amount - row.refunded, 0);
    return {
      id: signup.id,
      childName: signup.childName,
      dateOfBirth: signup.dateOfBirth ? toIsoDate(signup.dateOfBirth) : null,
      status: signup.status,
      amountDue: signup.amountDue,
      photoConsent: signup.photoConsent,
      parentPhone: signup.parentPhone,
      consentAt: signup.consentAt.toISOString(),
      details: wiped ? null : detailsOf(signup),
      editable: signup.status !== "WITHDRAWN" && !wiped && compareIsoDates(today, toIsoDate(trip.endsOn)) <= 0,
      payments: signup.payments.map((row) => ({
        id: row.id,
        amount: row.amount,
        refunded: row.refunded,
        paidOn: toIsoDate(row.paidOn),
        method: row.method,
      })),
      ...standingOf(trip, signup, paid, today),
    };
  });
}

/** One trip's page: the trip, and the parent's own sign-ups for it. */
export async function tripPage(slug: string, user: User | null, now = new Date()) {
  const today = todayIso(undefined, now);
  const trip = await prisma.trip.findUnique({ where: { slug }, include: { instalments: true } });
  if (!trip || !trip.published) throw new ApiError(404, "not_found", "Not found");
  const placed = (await placedCounts([trip.id])).get(trip.id) ?? 0;
  return {
    trip: publicView(trip, placed, today),
    mine: user ? await mineFor(trip, user, today) : [],
    children: user ? await householdChildren(user) : [],
    payOnline: paymentsConfigured(),
    parent: user ? { name: user.name ?? "", email: user.email } : null,
  };
}

export type SignupDetails = {
  medical: string | null;
  medication: string | null;
  allergies: string | null;
  dietary: string | null;
  doctor: string | null;
  contacts: Contact[];
  photoConsent: boolean;
  parentPhone: string | null;
};

export type SignupInput = SignupDetails & {
  personId: string | null;
  childName: string;
  dateOfBirth: IsoDate | null;
  consentBy: string;
};

/**
 * Signs a child up, with the parent's consent.
 *
 * A place if there is one, otherwise the waiting list — decided under the
 * trip's lock, so the last place goes to one child, not two. The consent text
 * is copied as it stood, so what a parent agreed to can't change under them.
 */
export async function signUp(slug: string, user: User, input: SignupInput, now = new Date()) {
  const today = todayIso(undefined, now);
  const trip = await prisma.trip.findUnique({ where: { slug }, include: { instalments: true } });
  if (!trip || !trip.published) throw new ApiError(404, "not_found", "Not found");
  const d = dates(trip);
  if (!isOpen(d, today)) throw new ApiError(409, "closed", "Sign-up for this trip has closed.");

  let childName = input.childName.trim();
  let dateOfBirth = input.dateOfBirth;
  if (input.personId) {
    const child = (await householdChildren(user)).find((row) => row.id === input.personId);
    if (!child) throw new ApiError(400, "bad_child", "That child isn't in your household.");
    childName = childName || child.name;
    dateOfBirth = dateOfBirth ?? child.dateOfBirth;
  }
  if (!childName) throw new ApiError(400, "no_name", "Give the child's name.");
  const tooOld = ageProblem(dateOfBirth, { minAge: trip.minAge, maxAge: trip.maxAge, startsOn: d.startsOn });
  if (tooOld) throw new ApiError(400, "age", tooOld);
  if (input.contacts.length === 0) throw new ApiError(400, "no_contact", "Give at least one person to ring in an emergency.");

  const signup = await prisma.$transaction(async (tx) => {
    await lockTrip(tx, trip.id);
    const twice = await tx.tripSignup.findFirst({
      where: { tripId: trip.id, parentId: user.id, status: { not: "WITHDRAWN" }, childName: { equals: childName, mode: "insensitive" } },
      select: { id: true },
    });
    if (twice) throw new ApiError(409, "already", `${childName} is already signed up.`);
    const placed = await tx.tripSignup.count({ where: { tripId: trip.id, status: "PLACE" } });
    const status: TripPlaceStatus = trip.places !== null && placed >= trip.places ? "WAITING" : "PLACE";
    return tx.tripSignup.create({
      data: {
        tripId: trip.id,
        parentId: user.id,
        parentName: user.name?.trim() || input.consentBy,
        parentEmail: user.email,
        parentPhone: input.parentPhone,
        personId: input.personId,
        childName,
        dateOfBirth: dateOfBirth ? fromIsoDate(dateOfBirth) : null,
        status,
        amountDue: trip.price,
        medical: input.medical,
        medication: input.medication,
        allergies: input.allergies,
        dietary: input.dietary,
        doctor: input.doctor,
        contacts: input.contacts,
        photoConsent: input.photoConsent,
        consentText: trip.consentText,
        consentBy: input.consentBy,
        consentAt: now,
      },
    });
  });

  const waiting = signup.status === "WAITING";
  await notifySubscribers(
    {
      title: `${waiting ? "Waiting list" : "Signed up"}: ${trip.title}`,
      body: `${childName}, by ${signup.parentName}`,
      url: `/admin/trips/${trip.id}`,
    },
    (await organiserIds()).filter((id) => id !== user.id),
  );
  const schedule = scheduleFor(planOf(trip), trip.price, signup.amountDue, today);
  const paying = schedule.length
    ? `\n\nThe cost is ${money(signup.amountDue)}: ${schedule.map((row) => `${money(row.amount)} by ${dateSpan(row.dueOn, row.dueOn)}`).join(", ")}.`
    : "";
  await sendEmail(
    user.email,
    waiting ? `${childName} is on the waiting list for ${trip.title}` : `${childName} is signed up for ${trip.title}`,
    waiting
      ? `The trip is full, so ${childName} is on the waiting list. We'll tell you if a place comes up.`
      : `${childName} has a place on ${trip.title}, ${dateSpan(d.startsOn, d.endsOn)}.${paying}\n\nYou can change their medical and contact details on the trip's page until it starts.`,
    siteUrl(`/trips/${trip.slug}`),
  );
  return { id: signup.id, status: signup.status };
}

async function ownSignup(id: string, user: User) {
  const signup = await prisma.tripSignup.findUnique({ where: { id }, include: { trip: { include: { instalments: true } } } });
  if (!signup || signup.parentId !== user.id) throw new ApiError(404, "not_found", "Not found");
  return signup;
}

/** A parent changes their child's details, up to the trip's last day. */
export async function updateMySignup(id: string, user: User, input: SignupDetails, now = new Date()) {
  const signup = await ownSignup(id, user);
  if (signup.status === "WITHDRAWN") throw new ApiError(409, "withdrawn", "That sign-up was withdrawn.");
  if (signup.trip.detailsWipedAt || compareIsoDates(todayIso(undefined, now), toIsoDate(signup.trip.endsOn)) > 0) {
    throw new ApiError(409, "over", "The trip is over.");
  }
  if (input.contacts.length === 0) throw new ApiError(400, "no_contact", "Give at least one person to ring in an emergency.");
  await prisma.tripSignup.update({
    where: { id },
    data: {
      medical: input.medical,
      medication: input.medication,
      allergies: input.allergies,
      dietary: input.dietary,
      doctor: input.doctor,
      contacts: input.contacts,
      photoConsent: input.photoConsent,
      parentPhone: input.parentPhone,
    },
  });
  return tripPage(signup.trip.slug, user, now);
}

/** A parent withdraws. Anything paid is for the organisers to sort out. */
export async function withdrawMySignup(id: string, user: User, now = new Date()) {
  const signup = await ownSignup(id, user);
  if (signup.status === "WITHDRAWN") return tripPage(signup.trip.slug, user, now);
  if (compareIsoDates(todayIso(undefined, now), toIsoDate(signup.trip.startsOn)) >= 0) {
    throw new ApiError(409, "started", "The trip has started. Speak to a leader.");
  }
  await prisma.tripSignup.update({ where: { id }, data: { status: "WITHDRAWN", withdrawnAt: now } });
  const waiting = signup.status === "PLACE"
    ? await prisma.tripSignup.findFirst({ where: { tripId: signup.tripId, status: "WAITING" }, orderBy: { createdAt: "asc" } })
    : null;
  await notifySubscribers(
    {
      title: `Withdrawn: ${signup.trip.title}`,
      body: `${signup.childName}${waiting ? ` — a place is free, and ${waiting.childName} is first on the waiting list` : ""}`,
      url: `/admin/trips/${signup.tripId}`,
    },
    await organiserIds(),
  );
  return tripPage(signup.trip.slug, user, now);
}

/** Opens a checkout for a payment towards a place, and returns where to go. */
export async function startTripCheckout(id: string, user: User, amount: number, now = new Date()) {
  if (!paymentsConfigured()) throw new ApiError(503, "payments_off", "Paying online isn't set up. Pay the church directly.");
  const signup = await ownSignup(id, user);
  if (signup.status !== "PLACE") throw new ApiError(409, "no_place", "Only a child with a place can be paid for.");
  const paid = (await paidBySignup([id])).get(id) ?? 0;
  const { owed } = standingOf(signup.trip, signup, paid, todayIso(undefined, now));
  const problem = payProblem(amount, owed);
  if (problem) throw new ApiError(400, "bad_amount", problem);
  const checkout = await openCheckout(
    tripCheckoutForm({
      signupId: signup.id,
      tripId: signup.tripId,
      title: signup.trip.title,
      childName: signup.childName,
      amount,
      email: user.email,
      returnUrl: siteUrl(`/trips/${signup.trip.slug}`),
    }),
  );
  return checkout.url;
}

/**
 * Records a payment made online, exactly once. Recorded even if the sign-up
 * or trip has gone: the money arrived, so the accounts say so.
 */
export async function recordTripPayment(
  incoming: TripCheckout,
): Promise<{ recorded: boolean; parentId: string | null; trip: { title: string; slug: string } | null }> {
  const seen = await prisma.tripPayment.findUnique({ where: { externalId: incoming.externalId }, select: { id: true } });
  const nothing = { recorded: false, parentId: null, trip: null };
  if (seen) return nothing;
  const signup = await prisma.tripSignup.findUnique({
    where: { id: incoming.signupId },
    select: { id: true, tripId: true, childName: true, parentId: true },
  });
  const tripId = signup?.tripId ?? incoming.tripId;
  const trip = tripId ? await prisma.trip.findUnique({ where: { id: tripId }, select: { id: true, title: true, slug: true } }) : null;
  try {
    await prisma.tripPayment.create({
      data: {
        signupId: signup?.id ?? null,
        tripId: trip?.id ?? null,
        tripTitle: trip?.title ?? "A trip that has since been deleted",
        childName: signup?.childName ?? "",
        amount: incoming.amount,
        method: "ONLINE",
        paidOn: fromIsoDate(toIsoDate(incoming.paidAt)),
        externalId: incoming.externalId,
        paymentRef: incoming.paymentRef,
      },
    });
  } catch (error) {
    // The processor sent the same event twice at once.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return nothing;
    throw error;
  }
  return { recorded: true, parentId: signup?.parentId ?? null, trip: trip ? { title: trip.title, slug: trip.slug } : null };
}

/** A refund the processor reports, as a running total. True if it was a trip's. */
export async function markTripRefunded(references: readonly string[], refunded: number | null, now = new Date()) {
  const payment = await prisma.tripPayment.findFirst({ where: { paymentRef: { in: [...references] } } });
  if (!payment) return false;
  const total = Math.min(payment.amount, refunded ?? payment.amount);
  if (total !== payment.refunded) {
    await prisma.tripPayment.update({ where: { id: payment.id }, data: { refunded: total, refundedOn: fromIsoDate(todayIso(undefined, now)) } });
  }
  return true;
}

/** Every trip a parent has signed a child up for, for /trips. */
export async function myTrips(user: User, now = new Date()) {
  const today = todayIso(undefined, now);
  const signups = await prisma.tripSignup.findMany({
    where: { parentId: user.id, status: { not: "WITHDRAWN" }, trip: { endsOn: { gte: fromIsoDate(today) } } },
    include: { trip: { include: { instalments: true } } },
    orderBy: { trip: { startsOn: "asc" } },
  });
  const paid = await paidBySignup(signups.map((row) => row.id));
  return signups.map((signup) => {
    const s = standingOf(signup.trip, signup, paid.get(signup.id) ?? 0, today);
    return {
      id: signup.id,
      childName: signup.childName,
      status: signup.status,
      trip: { slug: signup.trip.slug, title: signup.trip.title, when: dateSpan(toIsoDate(signup.trip.startsOn), toIsoDate(signup.trip.endsOn)) },
      owed: s.owed,
      dueNow: s.dueNow,
      next: s.next,
    };
  });
}

// --- Leaders -----------------------------------------------------------------

async function clearanceRows(userIds: string[]): Promise<Map<string, ClearanceRow[]>> {
  const rows = await prisma.volunteerClearance.findMany({
    where: { userId: { in: userIds } },
    select: { userId: true, kind: true, verifiedOn: true, expiresOn: true, withdrawnAt: true },
  });
  const byUser = new Map<string, ClearanceRow[]>();
  for (const row of rows) {
    const list = byUser.get(row.userId) ?? [];
    list.push({ kind: row.kind, verifiedOn: toIsoDate(row.verifiedOn), expiresOn: toIsoDate(row.expiresOn), withdrawnAt: row.withdrawnAt });
    byUser.set(row.userId, list);
  }
  return byUser;
}

function verdictFor(rows: ClearanceRow[], required: ClearanceKind[], trip: { endsOn: Date }, today: IsoDate) {
  const endsOn = toIsoDate(trip.endsOn);
  const verdict = mayServe({ rows, required, today: clearanceDay({ endsOn }, today), warnDays: 0 });
  return verdict.ok
    ? { ok: true as const, reason: null }
    : { ok: false as const, reason: leaderReason(verdict.failing, compareIsoDates(today, endsOn) > 0) };
}

export type TripAccess = "manage" | "lead" | "uncleared";

/**
 * What somebody may see of a trip: everything, the register, or only that
 * they're down as a leader and why they can't see the children yet.
 */
export async function tripAccess(user: User, tripId: string, now = new Date()): Promise<TripAccess | null> {
  if (await hasCapability(user, "run_trips")) return "manage";
  const [leader, trip] = await Promise.all([
    prisma.tripLeader.findUnique({ where: { tripId_userId: { tripId, userId: user.id } } }),
    prisma.trip.findUnique({ where: { id: tripId }, select: { endsOn: true, leadersRequire: true } }),
  ]);
  if (!leader || !trip) return null;
  const rows = (await clearanceRows([user.id])).get(user.id) ?? [];
  return verdictFor(rows, trip.leadersRequire, trip, todayIso(undefined, now)).ok ? "lead" : "uncleared";
}

/** The trips somebody is down to lead, for /trips. */
export async function tripsILead(user: User, now = new Date()) {
  const today = todayIso(undefined, now);
  const rows = await prisma.tripLeader.findMany({
    where: { userId: user.id, trip: { endsOn: { gte: fromIsoDate(today) } } },
    include: { trip: { select: { id: true, title: true, startsOn: true, endsOn: true, leadersRequire: true } } },
    orderBy: { trip: { startsOn: "asc" } },
  });
  const clearances = (await clearanceRows([user.id])).get(user.id) ?? [];
  return rows.map(({ trip }) => {
    const verdict = verdictFor(clearances, trip.leadersRequire, trip, today);
    return {
      id: trip.id,
      title: trip.title,
      when: dateSpan(toIsoDate(trip.startsOn), toIsoDate(trip.endsOn)),
      cleared: verdict.ok,
      reason: verdict.reason,
    };
  });
}

// --- Organising ----------------------------------------------------------------

export type TripInput = {
  title: string;
  summary: string | null;
  description: string | null;
  startsOn: IsoDate;
  endsOn: IsoDate;
  departs: string | null;
  returns: string | null;
  venue: string | null;
  address: string | null;
  minAge: number | null;
  maxAge: number | null;
  places: number | null;
  closesOn: IsoDate | null;
  published: boolean;
  price: number;
  fundId: string | null;
  consentText: string;
  ratio: number;
  leadersRequire: ClearanceKind[];
  wipeAfterDays: number;
  instalments: Instalment[];
};

/** Every trip, newest first, with its numbers. */
export async function tripList(now = new Date()) {
  const today = todayIso(undefined, now);
  const trips = await prisma.trip.findMany({
    include: {
      _count: { select: { leaders: true } },
      signups: { select: { status: true } },
    },
    orderBy: { startsOn: "desc" },
  });
  const sums = await prisma.tripPayment.groupBy({ by: ["tripId"], _sum: { amount: true, refunded: true } });
  const taken = new Map(sums.map((row) => [row.tripId, (row._sum.amount ?? 0) - (row._sum.refunded ?? 0)]));
  return trips.map((trip) => ({
    id: trip.id,
    title: trip.title,
    slug: trip.slug,
    published: trip.published,
    when: dateSpan(toIsoDate(trip.startsOn), toIsoDate(trip.endsOn)),
    over: compareIsoDates(today, toIsoDate(trip.endsOn)) > 0,
    places: trip.places,
    placed: trip.signups.filter((row) => row.status === "PLACE").length,
    waiting: trip.signups.filter((row) => row.status === "WAITING").length,
    leaders: trip._count.leaders,
    taken: taken.get(trip.id) ?? 0,
  }));
}

async function uniqueSlug(title: string, ignoreId?: string): Promise<string> {
  const base = slugify(title) || "trip";
  for (let n = 1; ; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const taken = await prisma.trip.findUnique({ where: { slug }, select: { id: true } });
    if (!taken || taken.id === ignoreId) return slug;
  }
}

function tripData(input: TripInput) {
  return {
    title: input.title,
    summary: input.summary,
    description: input.description,
    startsOn: fromIsoDate(input.startsOn),
    endsOn: fromIsoDate(input.endsOn),
    departs: input.departs,
    returns: input.returns,
    venue: input.venue,
    address: input.address,
    minAge: input.minAge,
    maxAge: input.maxAge,
    places: input.places,
    closesOn: input.closesOn ? fromIsoDate(input.closesOn) : null,
    published: input.published,
    price: input.price,
    fundId: input.fundId,
    consentText: input.consentText,
    ratio: input.ratio,
    leadersRequire: input.leadersRequire,
    wipeAfterDays: input.wipeAfterDays,
  };
}

/**
 * Creates or changes a trip. The plan is replaced whole. A change of price
 * doesn't change what a child already signed up pays: that was frozen when
 * they signed up, as a ticket's is.
 */
export async function saveTrip(id: string | null, input: TripInput, email: string) {
  const problem = tripProblem(input);
  if (problem) throw new ApiError(400, "bad_trip", problem);
  if (input.fundId && !(await prisma.givingFund.findUnique({ where: { id: input.fundId }, select: { id: true } }))) {
    throw new ApiError(400, "bad_fund", "That fund doesn't exist.");
  }
  const instalments = input.instalments.map((row) => ({ dueOn: fromIsoDate(row.dueOn), amount: row.amount }));
  if (id) {
    const existing = await prisma.trip.findUnique({ where: { id }, select: { id: true, detailsWipedAt: true } });
    if (!existing) throw new ApiError(404, "not_found", "Not found");
    await prisma.$transaction([
      prisma.tripInstalment.deleteMany({ where: { tripId: id } }),
      prisma.trip.update({ where: { id }, data: { ...tripData(input), instalments: { create: instalments } } }),
    ]);
    await logAudit(email, "update", "trip", id, input.title);
    return id;
  }
  const trip = await prisma.trip.create({
    data: { ...tripData(input), slug: await uniqueSlug(input.title), instalments: { create: instalments } },
  });
  await logAudit(email, "create", "trip", trip.id, input.title);
  return trip.id;
}

/** Everything about one trip, for whoever runs the trips. */
export async function tripDetail(id: string, now = new Date()) {
  const today = todayIso(undefined, now);
  const trip = await prisma.trip.findUnique({
    where: { id },
    include: {
      instalments: true,
      leaders: { include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: "asc" } },
      signups: { include: { payments: { orderBy: { paidOn: "asc" } } }, orderBy: { createdAt: "asc" } },
      headcounts: { orderBy: { takenAt: "desc" }, take: 20 },
    },
  });
  if (!trip) throw new ApiError(404, "not_found", "Not found");
  const d = dates(trip);
  const clearances = await clearanceRows(trip.leaders.map((row) => row.userId));
  const leaders = trip.leaders.map((row) => {
    const verdict = verdictFor(clearances.get(row.userId) ?? [], trip.leadersRequire, trip, today);
    return {
      id: row.id,
      userId: row.userId,
      name: row.user.name || row.user.email,
      email: row.user.email,
      phone: row.phone,
      cleared: verdict.ok,
      reason: verdict.reason,
    };
  });
  const wiped = trip.detailsWipedAt !== null;
  const signups = trip.signups.map((signup) => {
    const paid = signup.payments.reduce((sum, row) => sum + row.amount - row.refunded, 0);
    const s = standingOf(trip, signup, paid, today);
    return {
      id: signup.id,
      childName: signup.childName,
      age: signup.dateOfBirth ? ageOn(toIsoDate(signup.dateOfBirth), d.startsOn) : null,
      dateOfBirth: signup.dateOfBirth ? toIsoDate(signup.dateOfBirth) : null,
      status: signup.status,
      parentName: signup.parentName,
      parentEmail: signup.parentEmail,
      parentPhone: signup.parentPhone,
      photoConsent: signup.photoConsent,
      consentBy: signup.consentBy,
      consentAt: signup.consentAt.toISOString(),
      note: signup.note,
      details: wiped ? null : detailsOf(signup),
      amountDue: signup.amountDue,
      payments: signup.payments.map((row) => ({
        id: row.id,
        amount: row.amount,
        refunded: row.refunded,
        paidOn: toIsoDate(row.paidOn),
        method: row.method,
        note: row.note,
        online: row.externalId !== null,
      })),
      paid,
      owed: s.owed,
      dueNow: s.dueNow,
      next: s.next,
      behind: s.behind,
      createdAt: signup.createdAt.toISOString(),
    };
  });
  const placed = signups.filter((row) => row.status === "PLACE");
  const cleared = leaders.filter((row) => row.cleared).length;
  const needed = leadersNeeded(placed.length, trip.ratio);
  const funds = await prisma.givingFund.findMany({ select: { id: true, name: true, restricted: true }, orderBy: { name: "asc" } });
  return {
    trip: {
      ...publicView(trip, placed.length, today),
      address: trip.address,
      published: trip.published,
      fundId: trip.fundId,
      ratio: trip.ratio,
      leadersRequire: trip.leadersRequire,
      wipeAfterDays: trip.wipeAfterDays,
      wipeOn: wipeDay(d),
      wiped,
      closesOnSet: d.closesOn,
    },
    leaders,
    ratio: { children: placed.length, cleared, needed, short: Math.max(0, needed - cleared) },
    signups,
    money: {
      due: placed.reduce((sum, row) => sum + row.amountDue, 0),
      paid: signups.reduce((sum, row) => sum + row.paid, 0),
      behind: placed.filter((row) => row.behind).length,
    },
    headcounts: trip.headcounts.map((row) => ({
      id: row.id,
      label: row.label,
      takenAt: row.takenAt.toISOString(),
      takenBy: row.takenByEmail,
      present: row.present.length,
      expected: row.expected,
      missing: row.missing,
    })),
    funds,
  };
}

export async function addLeader(tripId: string, email: string, phone: string | null, by: string) {
  const [trip, user] = await Promise.all([
    prisma.trip.findUnique({ where: { id: tripId }, select: { id: true, title: true } }),
    prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true } }),
  ]);
  if (!trip) throw new ApiError(404, "not_found", "Not found");
  if (!user) throw new ApiError(400, "no_account", "Nobody has an account with that email.");
  try {
    await prisma.tripLeader.create({ data: { tripId, userId: user.id, phone } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ApiError(409, "already", "They're already a leader on this trip.");
    }
    throw error;
  }
  await logAudit(by, "add-leader", "trip", tripId, email);
  await notifySubscribers({ title: `You're a leader: ${trip.title}`, body: "See the trip, and what it needs from you.", url: "/trips" }, [user.id]);
}

export async function changeLeader(tripId: string, leaderId: string, phone: string | null) {
  const { count } = await prisma.tripLeader.updateMany({ where: { id: leaderId, tripId }, data: { phone } });
  if (count === 0) throw new ApiError(404, "not_found", "Not found");
}

export async function removeLeader(tripId: string, leaderId: string, by: string) {
  const { count } = await prisma.tripLeader.deleteMany({ where: { id: leaderId, tripId } });
  if (count === 0) throw new ApiError(404, "not_found", "Not found");
  await logAudit(by, "remove-leader", "trip", tripId, leaderId);
}

export type SignupChange =
  | { action: "move"; to: TripPlaceStatus; tell: boolean }
  | { action: "amount"; amountDue: number }
  | { action: "note"; note: string | null };

async function signupOf(tripId: string, signupId: string) {
  const signup = await prisma.tripSignup.findUnique({ where: { id: signupId }, include: { trip: true } });
  if (!signup || signup.tripId !== tripId) throw new ApiError(404, "not_found", "Not found");
  return signup;
}

/** An organiser moves a child on or off the waiting list, funds a place, or adds a note. */
export async function changeSignup(tripId: string, signupId: string, change: SignupChange, by: string, now = new Date()) {
  const signup = await signupOf(tripId, signupId);
  if (change.action === "note") {
    await prisma.tripSignup.update({ where: { id: signupId }, data: { note: change.note } });
    return;
  }
  if (change.action === "amount") {
    if (change.amountDue > signup.trip.price) throw new ApiError(400, "too_much", "That's more than the trip costs.");
    await prisma.tripSignup.update({ where: { id: signupId }, data: { amountDue: change.amountDue } });
    await logAudit(by, "funded-place", "trip", tripId, `${signup.childName}: ${money(change.amountDue)}`);
    return;
  }
  if (change.to === signup.status) return;
  await prisma.$transaction(async (tx) => {
    await lockTrip(tx, tripId);
    if (change.to === "PLACE" && signup.trip.places !== null) {
      const placed = await tx.tripSignup.count({ where: { tripId, status: "PLACE" } });
      if (placed >= signup.trip.places) throw new ApiError(409, "full", "The trip is full. Add a place first.");
    }
    await tx.tripSignup.update({
      where: { id: signupId },
      data: { status: change.to, withdrawnAt: change.to === "WITHDRAWN" ? now : null },
    });
  });
  await logAudit(by, "move", "trip", tripId, `${signup.childName}: ${change.to}`);
  if (change.tell) {
    const trip = signup.trip;
    const words: Record<TripPlaceStatus, [string, string]> = {
      PLACE: [`${signup.childName} has a place on ${trip.title}`, `A place has come up, and it's ${signup.childName}'s. See the trip's page for what to pay and when.`],
      WAITING: [`${signup.childName} is on the waiting list for ${trip.title}`, "We'll tell you if a place comes up."],
      WITHDRAWN: [`${signup.childName}'s place on ${trip.title}`, `${signup.childName} is no longer signed up. If that's a mistake, reply to this email.`],
    };
    const [subject, body] = words[change.to];
    await sendEmail(signup.parentEmail, subject, body, siteUrl(`/trips/${trip.slug}`));
    if (signup.parentId) await notifySubscribers({ title: subject, body, url: `/trips/${trip.slug}` }, [signup.parentId]);
  }
}

export type PaymentInput = { amount: number; method: Exclude<GiftSource, "ONLINE">; paidOn: IsoDate; note: string | null };

/** Money handed over or paid into the bank, recorded by an organiser. */
export async function recordPayment(tripId: string, signupId: string, input: PaymentInput, by: string, now = new Date()) {
  const signup = await signupOf(tripId, signupId);
  if (compareIsoDates(input.paidOn, todayIso(undefined, now)) > 0) throw new ApiError(400, "future", "That date hasn't come yet.");
  await prisma.tripPayment.create({
    data: {
      signupId,
      tripId,
      tripTitle: signup.trip.title,
      childName: signup.childName,
      amount: input.amount,
      method: input.method,
      paidOn: fromIsoDate(input.paidOn),
      note: input.note,
      recordedByEmail: by,
    },
  });
  await logAudit(by, "payment", "trip", tripId, `${signup.childName}: ${money(input.amount)}`);
}

/** How much of a payment has gone back. Online ones are refunded at the processor too. */
export async function refundTripPayment(tripId: string, paymentId: string, refunded: number, by: string, now = new Date()) {
  const payment = await prisma.tripPayment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.tripId !== tripId) throw new ApiError(404, "not_found", "Not found");
  if (refunded > payment.amount) throw new ApiError(400, "too_much", "That's more than was paid.");
  await prisma.tripPayment.update({
    where: { id: paymentId },
    data: { refunded, refundedOn: refunded > 0 ? fromIsoDate(todayIso(undefined, now)) : null },
  });
  await logAudit(by, "refund", "trip", tripId, `${payment.childName}: ${money(refunded)} of ${money(payment.amount)}`);
}

/** Takes off a payment recorded by mistake. One made online can't be: it happened. */
export async function deleteTripPayment(tripId: string, paymentId: string, by: string) {
  const payment = await prisma.tripPayment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.tripId !== tripId) throw new ApiError(404, "not_found", "Not found");
  if (payment.externalId) throw new ApiError(409, "online", "A payment made online can't be taken off. Refund it instead.");
  await prisma.tripPayment.delete({ where: { id: paymentId } });
  await logAudit(by, "payment-deleted", "trip", tripId, `${payment.childName}: ${money(payment.amount)} on ${toIsoDate(payment.paidOn)}`);
}

// --- On the trip ---------------------------------------------------------------

/**
 * What a leader takes on the trip: the children with places, their medical
 * details and who to ring, and the leaders. The register page keeps it on the
 * phone so it works with no signal, and clears it the day the details go.
 */
export async function tripPack(id: string, now = new Date()) {
  const today = todayIso(undefined, now);
  const trip = await prisma.trip.findUnique({
    where: { id },
    include: {
      leaders: { include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "asc" } },
      signups: { where: { status: "PLACE" }, orderBy: { childName: "asc" } },
      headcounts: { orderBy: { takenAt: "desc" }, take: 10 },
    },
  });
  if (!trip) throw new ApiError(404, "not_found", "Not found");
  const d = dates(trip);
  const wiped = trip.detailsWipedAt !== null || wipeDue(d, today);
  return {
    trip: {
      id: trip.id,
      title: trip.title,
      when: dateSpan(d.startsOn, d.endsOn),
      departs: trip.departs,
      returns: trip.returns,
      venue: trip.venue,
      address: trip.address,
      keepUntil: wipeDay(d),
      wiped,
    },
    leaders: trip.leaders.map((row) => ({ name: row.user.name || row.user.email, phone: row.phone })),
    children: trip.signups.map((signup) => ({
      id: signup.id,
      name: signup.childName,
      age: signup.dateOfBirth ? ageOn(toIsoDate(signup.dateOfBirth), d.startsOn) : null,
      dateOfBirth: signup.dateOfBirth ? toIsoDate(signup.dateOfBirth) : null,
      parentName: signup.parentName,
      parentPhone: signup.parentPhone,
      photoConsent: signup.photoConsent,
      note: signup.note,
      details: wiped ? null : detailsOf(signup),
    })),
    headcounts: trip.headcounts.map((row) => ({
      clientId: row.clientId,
      label: row.label,
      takenAt: row.takenAt.toISOString(),
      present: row.present,
      expected: row.expected,
    })),
  };
}

export type HeadcountInput = { clientId: string; label: string; takenAt: string; present: string[] };

/**
 * Saves a headcount taken on a phone. The same count sent twice — the phone
 * came back into signal halfway through sending — is kept once.
 */
export async function saveHeadcount(tripId: string, input: HeadcountInput, by: string, now = new Date()) {
  const existing = await prisma.tripHeadcount.findUnique({ where: { clientId: input.clientId } });
  if (existing) {
    if (existing.tripId !== tripId) throw new ApiError(409, "clash", "That count belongs to another trip.");
    return { id: existing.id, saved: false };
  }
  const placed = await prisma.tripSignup.findMany({ where: { tripId, status: "PLACE" }, select: { id: true, childName: true } });
  const present = [...new Set(input.present)].filter((id) => placed.some((row) => row.id === id));
  const missing = missingFrom(placed, present).map((row) => row.childName);
  const takenAt = new Date(input.takenAt);
  try {
    const row = await prisma.tripHeadcount.create({
      data: {
        tripId,
        clientId: input.clientId,
        label: input.label,
        takenAt: takenAt.getTime() > now.getTime() ? now : takenAt,
        takenByEmail: by,
        present,
        expected: placed.length,
        missing,
      },
    });
    return { id: row.id, saved: true, missing };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const again = await prisma.tripHeadcount.findUnique({ where: { clientId: input.clientId } });
      return { id: again?.id ?? "", saved: false };
    }
    throw error;
  }
}

/**
 * Clears the children's medical, dietary and contact details from every trip
 * past its day for it. Run nightly. Returns how many trips were cleared.
 */
export async function wipeTripDetails(now = new Date()) {
  const today = todayIso(undefined, now);
  const trips = await prisma.trip.findMany({ where: { detailsWipedAt: null, endsOn: { lt: fromIsoDate(today) } } });
  let cleared = 0;
  for (const trip of trips) {
    if (!wipeDue(dates(trip), today)) continue;
    await prisma.$transaction([
      prisma.tripSignup.updateMany({
        where: { tripId: trip.id },
        data: { medical: null, medication: null, allergies: null, dietary: null, doctor: null, contacts: Prisma.DbNull },
      }),
      prisma.trip.update({ where: { id: trip.id }, data: { detailsWipedAt: now } }),
    ]);
    await logAudit("system", "details-wiped", "trip", trip.id, trip.title);
    cleared += 1;
  }
  return cleared;
}

/** A parent's sign-ups, for their data export. */
export async function tripsExport(userId: string) {
  const signups = await prisma.tripSignup.findMany({
    where: { parentId: userId },
    include: { trip: { select: { title: true, startsOn: true, endsOn: true } }, payments: true },
    orderBy: { createdAt: "asc" },
  });
  return signups.map((signup) => ({
    trip: signup.trip.title,
    dates: dateSpan(toIsoDate(signup.trip.startsOn), toIsoDate(signup.trip.endsOn)),
    child: signup.childName,
    dateOfBirth: signup.dateOfBirth ? toIsoDate(signup.dateOfBirth) : null,
    status: signup.status,
    signedUpAt: signup.createdAt.toISOString(),
    consent: { by: signup.consentBy, at: signup.consentAt.toISOString(), text: signup.consentText, photos: signup.photoConsent },
    details: detailsOf(signup),
    amountDue: signup.amountDue,
    payments: signup.payments.map((row) => ({ amount: row.amount, refunded: row.refunded, paidOn: toIsoDate(row.paidOn), method: row.method })),
  }));
}
