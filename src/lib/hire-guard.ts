import { z } from "zod";
import { ApiError } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { isIsoDate } from "@/lib/dates";
import { isTimeZone } from "@/lib/hire";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";

/** Whoever takes the bookings. The admin screens work with the plugin off, so prices can be set before the page opens. */
export async function hireAdmin() {
  const user = await getCurrentUser();
  if (!user || !(await hasCapability(user, "manage_hire"))) throw new ApiError(404, "not_found", "Not found");
  return user;
}

export async function hireOn() {
  if (!(await isPluginEnabled("hall-hire"))) throw new ApiError(404, "not_found", "Not found");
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
const timeZone = z.string().max(64).refine(isTimeZone, "Not a time zone");

export const askSchema = z.object({
  date: z.string().max(10),
  start: z.string().max(5),
  end: z.string().max(5),
  weeks: z.number().int(),
});

export const enquirySchema = z.object({
  resourceId: z.string().min(1).max(64),
  organisation: required(200, "Say who the booking is for."),
  contactName: required(200, "Give your name."),
  contactEmail: z.string().trim().email("That isn't an email address.").max(254),
  contactPhone: text(40),
  claimsCommunity: z.boolean().default(false),
  purpose: required(500, "Say what it's for."),
  expected: z.number().int().min(1).max(10_000).nullable(),
  message: text(4000),
  ask: askSchema,
  timeZone,
  /** The box has to be ticked; the form won't send without it, and neither will this. */
  agreed: z.literal(true, { message: "Tick that you've read the hire agreement." }),
  website: z.string().max(500).optional(),
});

export const hireChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update"), rate: pence.nullable(), deposit: pence, fundId: z.string().min(1).nullable(), notes: text(10_000), resourceId: z.string().min(1) }),
  z.object({ action: z.literal("move"), to: z.enum(["ENQUIRY", "CONFIRMED", "DECLINED", "CANCELLED"]), reason: text(2000), tell: z.boolean().default(false) }),
  z.object({ action: z.literal("hirer"), hirerId: z.string().min(1).nullable().optional(), create: z.literal(true).optional() }),
  z.object({ action: z.literal("invoice"), send: z.boolean().default(false) }),
  z.object({ action: z.literal("pay"), paidOn: isoDate, method: z.enum(["CASH", "CHEQUE", "BANK_TRANSFER", "ONLINE", "OTHER"]) }),
  z.object({ action: z.literal("unpay") }),
  z.object({ action: z.literal("deposit"), to: z.enum(["NONE", "HELD", "RETURNED", "KEPT"]), on: isoDate.nullable(), note: text(1000) }),
]);

export const sessionsSchema = z.object({ ask: askSchema, timeZone });

export const settingsSchema = z.object({
  agreement: z.string().max(50_000),
  paymentDetails: text(2000),
  rooms: z
    .array(
      z.object({
        resourceId: z.string().min(1),
        offered: z.boolean(),
        hourlyRate: pence,
        communityRate: pence,
        deposit: pence,
        blurb: text(300),
      }),
    )
    .max(200),
});

export const hirerSchema = z.object({
  name: required(200, "Give the group's name."),
  contactName: required(200, "Give a contact."),
  contactEmail: z.string().trim().email("That isn't an email address.").max(254),
  contactPhone: text(40),
  community: z.boolean(),
  notes: text(4000),
});

export const keySchema = z.object({
  label: required(100, "Name the key."),
  hirerId: z.string().min(1).nullable(),
  holderName: text(200),
  since: isoDate.nullable(),
  notes: text(1000),
});
