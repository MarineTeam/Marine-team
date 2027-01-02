import { Prisma, type ClearanceKind, type LiftMatchStatus, type User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { mayServe } from "@/lib/clearance";
import { safeguardingSettings } from "@/lib/clearance-query";
import { toIsoDate, todayIso } from "@/lib/dates";
import { prisma, type PrismaTransaction } from "@/lib/db";
import {
  allowedActions,
  areasProblem,
  checkAction,
  detailsVisible,
  isPaused,
  matchLabel,
  needsClearance,
  noticeFor,
  pairingProblem,
  seatsLeft,
  shortName,
  type LiftAction,
  type Side,
} from "@/lib/lifts";
import { notifySubscribers } from "@/lib/push";

/**
 * The database side of lifts. Every read that shows one member to another
 * goes through `presentMatch`, which is the only place a pickup or a contact
 * leaves this file — and only for an agreed, unpaused lift, to the other
 * person in it.
 */

const nameOf = (user: { displayName: string | null; name: string | null }) =>
  user.displayName?.trim() || user.name?.trim() || "A member";

const OPEN: LiftMatchStatus[] = ["PROPOSED", "AGREED"];

/** Whether each of these people holds what a driver needs for a child's lift, as the church has set it. */
async function clearedDrivers(userIds: readonly string[]): Promise<Map<string, boolean>> {
  const settings = await safeguardingSettings();
  const result = new Map<string, boolean>();
  if (userIds.length === 0) return result;
  if (settings.liftsRequire.length === 0) {
    for (const id of userIds) result.set(id, true);
    return result;
  }
  const rows = await prisma.volunteerClearance.findMany({
    where: { userId: { in: [...new Set(userIds)] } },
    select: { userId: true, kind: true, verifiedOn: true, expiresOn: true, withdrawnAt: true },
  });
  const today = todayIso();
  for (const id of userIds) {
    const mine = rows
      .filter((row) => row.userId === id)
      .map((row) => ({ kind: row.kind, verifiedOn: toIsoDate(row.verifiedOn), expiresOn: toIsoDate(row.expiresOn), withdrawnAt: row.withdrawnAt }));
    result.set(id, mayServe({ rows: mine, required: settings.liftsRequire, today, warnDays: settings.warnDays }).ok);
  }
  return result;
}

/** Passengers already in agreed lifts with this offer. */
async function agreedPassengers(tx: PrismaTransaction, offerId: string, except?: string) {
  const agreed = await tx.liftMatch.findMany({
    where: { offerId, status: "AGREED", ...(except ? { id: { not: except } } : {}) },
    select: { request: { select: { passengers: true } } },
  });
  return agreed.reduce((total, match) => total + match.request.passengers, 0);
}

const personShape = { select: { id: true, displayName: true, name: true } } as const;
const matchInclude = {
  offer: { include: { user: personShape, area: true } },
  request: { include: { user: personShape, area: true } },
} as const;
type MatchRow = Prisma.LiftMatchGetPayload<{ include: typeof matchInclude }>;

/** One match as `side` sees it: the other person, and their details only when the lift allows. */
function presentMatch(match: MatchRow, side: Side, cleared: Map<string, boolean>) {
  const clearanceNeeded = needsClearance(match.request);
  const driverCleared = cleared.get(match.offer.userId) ?? false;
  const visible = detailsVisible(match.status, clearanceNeeded, driverCleared);
  const paused = isPaused(match.status, clearanceNeeded, driverCleared);
  const other = side === "DRIVER" ? match.request : match.offer;
  const otherName = nameOf(other.user);
  return {
    id: match.id,
    status: match.status,
    label: matchLabel(match, side, paused),
    actions: allowedActions(match, side),
    paused,
    area: other.area.name,
    name: visible ? otherName : shortName(otherName),
    note: other.note,
    passengers: match.request.passengers,
    withChild: match.request.withChild,
    withAdultAtRisk: match.request.withAdultAtRisk,
    // The two things this feature exists to keep close.
    pickup: visible && side === "DRIVER" ? match.request.pickup : null,
    contact: visible ? other.contact : null,
  };
}

/** Everything the member's page needs: their offer and request, their lifts, and who they could ask. */
export async function liftsPage(user: User) {
  const [areas, offer, request, settings] = await Promise.all([
    prisma.liftArea.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }] }),
    prisma.liftOffer.findUnique({ where: { userId: user.id }, include: { area: true } }),
    prisma.liftRequest.findUnique({ where: { userId: user.id }, include: { area: true } }),
    safeguardingSettings(),
  ]);
  const matches = await prisma.liftMatch.findMany({
    where: {
      status: { in: OPEN },
      OR: [...(offer ? [{ offerId: offer.id }] : []), ...(request ? [{ requestId: request.id }] : [])],
    },
    include: matchInclude,
    orderBy: { updatedAt: "desc" },
  });
  const validMatches = offer || request ? matches : [];

  // Who they might ask: drivers in their area for a rider, riders in their area for a driver.
  const taken = new Set(validMatches.map((match) => `${match.offerId}:${match.requestId}`));
  const [drivers, riders] = await Promise.all([
    request?.active
      ? prisma.liftOffer.findMany({
          where: { areaId: request.areaId, active: true, userId: { not: user.id } },
          include: { user: personShape },
          orderBy: { createdAt: "asc" },
        })
      : [],
    offer?.active
      ? prisma.liftRequest.findMany({
          where: { areaId: offer.areaId, active: true, userId: { not: user.id } },
          include: { user: personShape },
          orderBy: { createdAt: "asc" },
        })
      : [],
  ]);
  const cleared = await clearedDrivers([
    user.id,
    ...drivers.map((driver) => driver.userId),
    ...validMatches.map((match) => match.offer.userId),
  ]);
  const seatsTaken = new Map<string, number>();
  const agreedRows = await prisma.liftMatch.findMany({
    where: { status: "AGREED", offerId: { in: [...drivers.map((driver) => driver.id), ...(offer ? [offer.id] : [])] } },
    select: { offerId: true, request: { select: { passengers: true } } },
  });
  for (const row of agreedRows) seatsTaken.set(row.offerId, (seatsTaken.get(row.offerId) ?? 0) + row.request.passengers);

  const meCleared = cleared.get(user.id) ?? false;
  const requestNeedsClearance = request ? needsClearance(request) : false;
  const mySeatsLeft = offer ? seatsLeft(offer.seats, seatsTaken.get(offer.id) ?? 0) : 0;

  return {
    areas: areas.map((area) => ({ id: area.id, name: area.name })),
    requires: settings.liftsRequire,
    meCleared,
    offer: offer && {
      areaId: offer.areaId,
      area: offer.area.name,
      seats: offer.seats,
      seatsLeft: mySeatsLeft,
      note: offer.note,
      contact: offer.contact,
      active: offer.active,
    },
    request: request && {
      areaId: request.areaId,
      area: request.area.name,
      passengers: request.passengers,
      withChild: request.withChild,
      withAdultAtRisk: request.withAdultAtRisk,
      note: request.note,
      pickup: request.pickup,
      contact: request.contact,
      active: request.active,
    },
    asDriver: validMatches.filter((match) => match.offerId === offer?.id).map((match) => presentMatch(match, "DRIVER", cleared)),
    asRider: validMatches.filter((match) => match.requestId === request?.id).map((match) => presentMatch(match, "RIDER", cleared)),
    // A family's request is shown only drivers who could take it; a full car isn't shown at all.
    drivers: request
      ? drivers
          .filter((driver) => !taken.has(`${driver.id}:${request.id}`))
          .filter((driver) => !requestNeedsClearance || cleared.get(driver.userId))
          .map((driver) => ({ offer: driver, left: seatsLeft(driver.seats, seatsTaken.get(driver.id) ?? 0) }))
          .filter(({ left }) => left >= request.passengers)
          .map(({ offer: driver, left }) => ({ offerId: driver.id, name: shortName(nameOf(driver.user)), note: driver.note, seatsLeft: left }))
      : [],
    // A request with a child or an adult who needs care isn't shown to a driver who couldn't take it.
    riders: offer
      ? riders
          .filter((rider) => !taken.has(`${offer.id}:${rider.id}`))
          .filter((rider) => !needsClearance(rider) || meCleared)
          .map((rider) => ({
            requestId: rider.id,
            name: shortName(nameOf(rider.user)),
            note: rider.note,
            passengers: rider.passengers,
            withChild: rider.withChild,
            withAdultAtRisk: rider.withAdultAtRisk,
            canOffer: rider.passengers <= mySeatsLeft,
            why: rider.passengers > mySeatsLeft ? "Not enough seats left in your car." : null,
          }))
      : [],
  };
}

export type OfferInput = { areaId: string; seats: number; note: string | null; contact: string | null; active: boolean };
export type RequestInput = {
  areaId: string;
  passengers: number;
  withChild: boolean;
  withAdultAtRisk: boolean;
  note: string | null;
  pickup: string | null;
  contact: string | null;
  active: boolean;
};

async function ensureArea(areaId: string) {
  if (!(await prisma.liftArea.findUnique({ where: { id: areaId } }))) throw new ApiError(400, "no_area", "Choose an area from the list.");
}

export async function saveOffer(user: User, input: OfferInput) {
  await ensureArea(input.areaId);
  await prisma.$transaction(async (tx) => {
    const current = await tx.liftOffer.findUnique({ where: { userId: user.id } });
    if (current) {
      await tx.$queryRaw`SELECT id FROM "LiftOffer" WHERE id = ${current.id} FOR UPDATE`;
      const taken = await agreedPassengers(tx, current.id);
      if (input.seats < taken) {
        throw new ApiError(409, "seats_taken", `You've agreed lifts for ${taken}. Stop one before offering fewer seats.`);
      }
    }
    await tx.liftOffer.upsert({ where: { userId: user.id }, create: { userId: user.id, ...input }, update: input });
  });
}

export async function saveRequest(user: User, input: RequestInput) {
  await ensureArea(input.areaId);
  await prisma.$transaction(async (tx) => {
    const current = await tx.liftRequest.findUnique({ where: { userId: user.id } });
    if (current && input.passengers > current.passengers) {
      // More people in a car already agreed: only if it has the room.
      const agreed = await tx.liftMatch.findMany({ where: { requestId: current.id, status: "AGREED" }, select: { id: true, offer: true } });
      for (const match of agreed) {
        await tx.$queryRaw`SELECT id FROM "LiftOffer" WHERE id = ${match.offer.id} FOR UPDATE`;
        const taken = await agreedPassengers(tx, match.offer.id, match.id);
        if (taken + input.passengers > match.offer.seats) {
          throw new ApiError(409, "seats_taken", "Your driver hasn't room for that many. Stop that lift first, or ask them.");
        }
      }
    }
    await tx.liftRequest.upsert({ where: { userId: user.id }, create: { userId: user.id, ...input }, update: input });
  });
}

/** Stops an offer or request altogether, telling whoever it was agreed or pending with. */
export async function removeMine(user: User, which: "offer" | "request") {
  const mine =
    which === "offer"
      ? await prisma.liftOffer.findUnique({ where: { userId: user.id }, include: { area: true } })
      : await prisma.liftRequest.findUnique({ where: { userId: user.id }, include: { area: true } });
  if (!mine) throw new ApiError(404, "not_found", `You haven't ${which === "offer" ? "offered lifts" : "asked for a lift"}.`);
  const open = await prisma.liftMatch.findMany({
    where: { status: { in: OPEN }, ...(which === "offer" ? { offerId: mine.id } : { requestId: mine.id }) },
    include: matchInclude,
  });
  if (which === "offer") await prisma.liftOffer.delete({ where: { id: mine.id } });
  else await prisma.liftRequest.delete({ where: { id: mine.id } });
  const side: Side = which === "offer" ? "DRIVER" : "RIDER";
  for (const match of open) {
    const otherId = side === "DRIVER" ? match.request.userId : match.offer.userId;
    const event: LiftAction = match.status === "AGREED" ? "end" : match.askedBy === side ? "withdraw" : "decline";
    await notifySubscribers({ ...noticeFor(event, side, nameOf(user), mine.area.name), url: "/lifts" }, [otherId]);
  }
}

/**
 * Asks somebody: a rider asking a driver (pass the driver's offer), or a
 * driver offering a rider (pass the rider's request). Under a lock on the
 * offer, so two riders can't both take the last seat.
 */
export async function ask(user: User, target: { offerId: string } | { requestId: string }) {
  const side: Side = "offerId" in target ? "RIDER" : "DRIVER";
  const result = await prisma.$transaction(async (tx) => {
    const offer =
      side === "RIDER"
        ? await tx.liftOffer.findUnique({ where: { id: (target as { offerId: string }).offerId }, include: { area: true } })
        : await tx.liftOffer.findUnique({ where: { userId: user.id }, include: { area: true } });
    const request =
      side === "DRIVER"
        ? await tx.liftRequest.findUnique({ where: { id: (target as { requestId: string }).requestId }, include: { area: true } })
        : await tx.liftRequest.findUnique({ where: { userId: user.id }, include: { area: true } });
    if (side === "RIDER" && !request) throw new ApiError(409, "no_request", "Say where you need a lift from first.");
    if (side === "DRIVER" && !offer) throw new ApiError(409, "no_offer", "Offer lifts first.");
    if (!offer || !request) throw new ApiError(404, "not_found", "They aren't on Lifts any more.");
    await tx.$queryRaw`SELECT id FROM "LiftOffer" WHERE id = ${offer.id} FOR UPDATE`;
    const existing = await tx.liftMatch.findUnique({ where: { offerId_requestId: { offerId: offer.id, requestId: request.id } } });
    if (existing && OPEN.includes(existing.status)) {
      throw new ApiError(409, "already", existing.status === "AGREED" ? "You've already agreed this lift." : "One of you has already asked.");
    }
    const cleared = await clearedDrivers([offer.userId]);
    const problem = pairingProblem({
      sameUser: offer.userId === request.userId,
      offerActive: offer.active,
      requestActive: request.active,
      request,
      driverCleared: cleared.get(offer.userId) ?? false,
      seats: offer.seats,
      agreedPassengers: await agreedPassengers(tx, offer.id),
    });
    if (problem) throw new ApiError(409, "cant_pair", problem);
    const data = { status: "PROPOSED" as const, askedBy: side, agreedAt: null, endedAt: null };
    const match = existing
      ? await tx.liftMatch.update({ where: { id: existing.id }, data })
      : await tx.liftMatch.create({ data: { offerId: offer.id, requestId: request.id, ...data } });
    return { match, otherId: side === "RIDER" ? offer.userId : request.userId, area: (side === "RIDER" ? request : offer).area.name };
  });
  await notifySubscribers({ ...noticeFor("ask", side, nameOf(user), result.area), url: "/lifts" }, [result.otherId]);
  return { id: result.match.id };
}

/** Says yes, says no, takes back an ask, or stops a lift. */
export async function act(user: User, matchId: string, action: LiftAction) {
  const result = await prisma.$transaction(async (tx) => {
    const match = await tx.liftMatch.findUnique({ where: { id: matchId }, include: matchInclude });
    const side: Side | null = match?.offer.userId === user.id ? "DRIVER" : match?.request.userId === user.id ? "RIDER" : null;
    if (!match || !side) throw new ApiError(404, "not_found", "That lift isn't yours.");
    const checked = checkAction(match, side, action);
    if (!checked.ok) throw new ApiError(409, "not_now", checked.message);
    if (action === "agree") {
      await tx.$queryRaw`SELECT id FROM "LiftOffer" WHERE id = ${match.offerId} FOR UPDATE`;
      const cleared = await clearedDrivers([match.offer.userId]);
      const problem = pairingProblem({
        sameUser: false,
        offerActive: match.offer.active,
        requestActive: match.request.active,
        request: match.request,
        driverCleared: cleared.get(match.offer.userId) ?? false,
        seats: match.offer.seats,
        agreedPassengers: await agreedPassengers(tx, match.offerId, match.id),
      });
      if (problem) throw new ApiError(409, "cant_pair", problem);
    }
    const now = new Date();
    await tx.liftMatch.update({
      where: { id: matchId },
      data: { status: checked.status, ...(action === "agree" ? { agreedAt: now } : { endedAt: now }) },
    });
    const mine = side === "DRIVER" ? match.offer : match.request;
    return { side, otherId: side === "DRIVER" ? match.request.userId : match.offer.userId, area: mine.area.name };
  });
  await notifySubscribers({ ...noticeFor(action, result.side, nameOf(user), result.area), url: "/lifts" }, [result.otherId]);
}

/** The office's view: numbers by area, and agreed lifts with their safeguarding state — never an address or a contact. */
export async function liftsForAdmin() {
  const [areas, offers, requests, agreed, settings] = await Promise.all([
    prisma.liftArea.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }] }),
    prisma.liftOffer.findMany({ where: { active: true }, select: { areaId: true, seats: true } }),
    prisma.liftRequest.findMany({
      where: { active: true },
      select: { id: true, areaId: true, withChild: true, withAdultAtRisk: true, matches: { where: { status: "AGREED" }, select: { id: true } } },
    }),
    prisma.liftMatch.findMany({ where: { status: "AGREED" }, include: matchInclude, orderBy: { agreedAt: "desc" } }),
    safeguardingSettings(),
  ]);
  const cleared = await clearedDrivers(agreed.map((match) => match.offer.userId));
  return {
    requires: settings.liftsRequire,
    areas: areas.map((area) => {
      const here = requests.filter((request) => request.areaId === area.id);
      return {
        id: area.id,
        name: area.name,
        drivers: offers.filter((offer) => offer.areaId === area.id).length,
        seats: offers.filter((offer) => offer.areaId === area.id).reduce((total, offer) => total + offer.seats, 0),
        riders: here.length,
        waiting: here.filter((request) => request.matches.length === 0).length,
        waitingNeedClearance: here.filter((request) => request.matches.length === 0 && needsClearance(request)).length,
      };
    }),
    lifts: agreed.map((match) => {
      const clearanceNeeded = needsClearance(match.request);
      const driverCleared = cleared.get(match.offer.userId) ?? false;
      return {
        id: match.id,
        area: match.request.area.name,
        driver: nameOf(match.offer.user),
        rider: nameOf(match.request.user),
        passengers: match.request.passengers,
        withChild: match.request.withChild,
        withAdultAtRisk: match.request.withAdultAtRisk,
        clearanceNeeded,
        driverCleared,
        paused: isPaused(match.status, clearanceNeeded, driverCleared),
        agreedOn: match.agreedAt ? toIsoDate(match.agreedAt) : null,
      };
    }),
  };
}

/**
 * Replaces the list of areas: renames by id, adds new ones, removes the rest
 * — unless somebody's offer or request is in one, which would strand them.
 */
export async function saveAreas(list: { id: string | null; name: string }[], email: string) {
  const problem = areasProblem(list.map((area) => area.name));
  if (problem) throw new ApiError(400, "bad_areas", problem);
  await prisma.$transaction(async (tx) => {
    const current = await tx.liftArea.findMany({ include: { _count: { select: { offers: true, requests: true } } } });
    const keep = new Set(list.map((area) => area.id).filter(Boolean));
    for (const area of current) {
      if (keep.has(area.id)) continue;
      if (area._count.offers + area._count.requests > 0) {
        throw new ApiError(409, "area_in_use", `"${area.name}" still has people offering or needing lifts in it. Rename it instead, or ask them to move.`);
      }
      await tx.liftArea.delete({ where: { id: area.id } });
    }
    // Names are unique, so clear the way before renaming into each other's names.
    for (const area of current.filter((row) => keep.has(row.id))) {
      await tx.liftArea.update({ where: { id: area.id }, data: { name: `__renaming_${area.id}` } });
    }
    for (const [position, area] of list.entries()) {
      const data = { name: area.name.trim(), position };
      if (area.id && current.some((row) => row.id === area.id)) await tx.liftArea.update({ where: { id: area.id }, data });
      else await tx.liftArea.create({ data });
    }
  });
  await logAudit(email, "save-lift-areas", "lifts", null, list.map((area) => area.name.trim()).join(", "));
}

export async function setLiftsRequire(kinds: ClearanceKind[], email: string) {
  await safeguardingSettings();
  await prisma.safeguardingSettings.update({ where: { id: "singleton" }, data: { liftsRequire: kinds } });
  await logAudit(email, "set-lifts-clearance", "safeguarding", "singleton", kinds.join(", ") || "none");
}

/** Somebody's own lifts, for their data download: everything they typed, and who they were matched with. */
export async function liftsExport(userId: string) {
  const [offer, request] = await Promise.all([
    prisma.liftOffer.findUnique({ where: { userId }, include: { area: true } }),
    prisma.liftRequest.findUnique({ where: { userId }, include: { area: true } }),
  ]);
  if (!offer && !request) return null;
  const matches = await prisma.liftMatch.findMany({
    where: { OR: [...(offer ? [{ offerId: offer.id }] : []), ...(request ? [{ requestId: request.id }] : [])] },
    include: matchInclude,
    orderBy: { createdAt: "asc" },
  });
  return {
    offer: offer && { area: offer.area.name, seats: offer.seats, note: offer.note, contact: offer.contact, active: offer.active },
    request: request && {
      area: request.area.name,
      passengers: request.passengers,
      withChild: request.withChild,
      withAdultAtRisk: request.withAdultAtRisk,
      note: request.note,
      pickup: request.pickup,
      contact: request.contact,
      active: request.active,
    },
    lifts: matches.map((match) => ({
      as: match.offerId === offer?.id ? "driver" : "rider",
      with: nameOf(match.offerId === offer?.id ? match.request.user : match.offer.user),
      status: match.status,
      askedBy: match.askedBy.toLowerCase(),
      agreedAt: match.agreedAt?.toISOString() ?? null,
      endedAt: match.endedAt?.toISOString() ?? null,
    })),
  };
}
