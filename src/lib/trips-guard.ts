import type { User } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "@/lib/api-guard";
import { CLEARANCE_KINDS } from "@/lib/clearance";
import { getCurrentUser } from "@/lib/current-user";
import { isIsoDate } from "@/lib/dates";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";
import { MAX_CONTACTS, MAX_INSTALMENTS } from "@/lib/trips";
import { tripAccess } from "@/lib/trips-query";

/** Whoever runs the trips. The admin screens work with the plugin off, so a trip can be set up before the page opens. */
export async function tripsAdmin() {
  const user = await getCurrentUser();
  if (!user || !(await hasCapability(user, "run_trips"))) throw new ApiError(404, "not_found", "Not found");
  return user;
}

export async function tripsOn() {
  if (!(await isPluginEnabled("trips"))) throw new ApiError(404, "not_found", "Not found");
}

/** A signed-in member, for signing a child up: consent needs somebody to give it. */
export async function tripsMember(): Promise<User> {
  await tripsOn();
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "unauthorized", "Sign in to sign a child up.");
  return user;
}

/**
 * Whoever may take the trip's register and see its emergency sheet: those
 * who run trips, and its leaders while their clearances hold. A leader whose
 * check has lapsed is told why, rather than shown a page that doesn't exist.
 */
export async function tripLeader(tripId: string): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(404, "not_found", "Not found");
  const access = await tripAccess(user, tripId);
  if (access === "uncleared") {
    throw new ApiError(403, "not_cleared", "Your safeguarding check doesn't cover this trip, so you can't see the children's details yet.");
  }
  if (!access) throw new ApiError(404, "not_found", "Not found");
  return user;
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null));
const required = (max: number, message: string) => z.string().trim().min(1, message).max(max);
const isoDate = z.string().refine(isIsoDate, "Not a date");
const pence = z.number().int().min(0).max(10_000_000);

const contact = z.object({
  name: required(120, "Give each contact's name."),
  relation: z.string().trim().max(60).default(""),
  phone: required(40, "Give each contact's phone number."),
});

const details = {
  medical: text(2000),
  medication: text(2000),
  allergies: text(1000),
  dietary: text(1000),
  doctor: text(500),
  contacts: z.array(contact).max(MAX_CONTACTS),
  photoConsent: z.boolean().default(false),
  parentPhone: text(40),
};

export const detailsSchema = z.object(details);

export const signupSchema = z.object({
  ...details,
  personId: z.string().min(1).max(64).nullable().default(null),
  childName: z.string().trim().max(120).default(""),
  dateOfBirth: isoDate.nullable().default(null),
  /** The parent's name, typed: what a signature on the paper form was. */
  consentBy: required(120, "Type your name to give consent."),
  agreed: z.literal(true, { message: "Tick that you agree." }),
});

export const paySchema = z.object({ amount: z.number().int().min(1).max(10_000_000) });

export const tripSchema = z.object({
  title: required(200, "Give the trip a name."),
  summary: text(300),
  description: text(20_000),
  startsOn: isoDate,
  endsOn: isoDate,
  departs: text(300),
  returns: text(300),
  venue: text(200),
  address: text(500),
  minAge: z.number().int().min(0).max(25).nullable(),
  maxAge: z.number().int().min(0).max(25).nullable(),
  places: z.number().int().min(1).max(1000).nullable(),
  closesOn: isoDate.nullable(),
  published: z.boolean(),
  price: pence,
  fundId: z.string().min(1).nullable(),
  consentText: z.string().max(20_000).transform((value) => value.trim()),
  ratio: z.number().int().min(1).max(30),
  leadersRequire: z.array(z.enum(CLEARANCE_KINDS)).max(CLEARANCE_KINDS.length).transform((kinds) => [...new Set(kinds)]),
  wipeAfterDays: z.number().int().min(1).max(90),
  instalments: z.array(z.object({ dueOn: isoDate, amount: pence })).max(MAX_INSTALMENTS),
});

export const leaderSchema = z.object({
  email: z.string().trim().email("That isn't an email address.").max(254),
  phone: text(40),
});

export const leaderPhoneSchema = z.object({ phone: text(40) });

export const signupChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), to: z.enum(["PLACE", "WAITING", "WITHDRAWN"]), tell: z.boolean().default(false) }),
  z.object({ action: z.literal("amount"), amountDue: pence }),
  z.object({ action: z.literal("note"), note: text(2000) }),
]);

export const paymentSchema = z.object({
  amount: z.number().int().min(1).max(10_000_000),
  method: z.enum(["CASH", "CHEQUE", "BANK_TRANSFER", "OTHER"]),
  paidOn: isoDate,
  note: text(500),
});

export const refundSchema = z.object({ refunded: pence });

export const headcountSchema = z.object({
  clientId: z.string().min(8).max(64),
  label: required(80, "Say where the count was taken."),
  takenAt: z.string().datetime(),
  present: z.array(z.string().min(1).max(64)).max(1000),
});
