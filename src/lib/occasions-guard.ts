import { z } from "zod";
import { ApiError } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { isIsoDate } from "@/lib/dates";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";

/** Whoever arranges them. The admin screens work with the plugin off, so a church can set up before it opens the form. */
export async function occasionsAdmin() {
  const user = await getCurrentUser();
  if (!user || !(await hasCapability(user, "arrange_occasions"))) throw new ApiError(404, "not_found", "Not found");
  return user;
}

export async function occasionsOn() {
  if (!(await isPluginEnabled("occasions"))) throw new ApiError(404, "not_found", "Not found");
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null));
const required = (max: number, message: string) => z.string().trim().min(1, message).max(max);
const isoDate = z.string().refine(isIsoDate, "Not a date");
const kind = z.enum(["BAPTISM", "WEDDING", "FUNERAL"]);

export const enquirySchema = z.object({
  kind,
  names: required(300, "Say who it's for."),
  preferredDates: text(500),
  message: text(4000),
  contactName: required(200, "Give your name."),
  contactEmail: z.string().trim().email("That isn't an email address.").max(254),
  contactPhone: text(40),
  /** Left empty by people; filled in by scripts that fill in everything. */
  website: z.string().max(500).optional(),
});

export const occasionChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"),
    names: required(300, "Say who it's for."),
    contactName: required(200, "Give a contact name."),
    contactEmail: z.string().trim().email("That isn't an email address.").max(254),
    contactPhone: text(40),
    preferredDates: text(500),
    notes: text(10_000),
    place: text(300),
    startsAt: z.string().max(40).nullable(),
    durationMinutes: z.number().int(),
    ministerId: z.string().min(1).nullable(),
    roomId: z.string().min(1).nullable(),
  }),
  z.object({
    action: z.literal("move"),
    to: z.enum(["ENQUIRY", "BOOKED", "DONE", "DECLINED", "WITHDRAWN"]),
    reason: text(2000),
    tell: z.boolean().default(false),
  }),
]);

export const sessionSchema = z.object({ title: required(200, "Say what the session is."), startsAt: z.string().max(40) });
export const sessionChangeSchema = z.object({ done: z.boolean() });

export const feeSchema = z.object({
  description: required(200, "Say what the fee is for."),
  amount: z.number().int(),
  fundId: z.string().min(1).nullable(),
});

export const feeChangeSchema = z.discriminatedUnion("paid", [
  z.object({
    paid: z.literal(true),
    paidOn: isoDate,
    method: z.enum(["CASH", "CHEQUE", "BANK_TRANSFER", "ONLINE", "OTHER"]),
    fundId: z.string().min(1).nullable(),
  }),
  z.object({ paid: z.literal(false) }),
]);

const baptismDetails = z.object({
  dateOfBirth: isoDate.nullable(),
  parents: z.string().trim().max(500),
  godparents: text(500),
  address: text(500),
});
const weddingDetails = z.object({ partyA: z.string().trim().max(200), partyB: z.string().trim().max(200), witnesses: text(500) });
const funeralDetails = z.object({
  dateOfDeath: isoDate.nullable(),
  age: z.number().int().nullable(),
  disposal: z.enum(["BURIAL", "CREMATION", "OTHER"]).nullable(),
  restingPlace: text(300),
});

export const kindSchema = kind;

export function entrySchema(forKind: "BAPTISM" | "WEDDING" | "FUNERAL") {
  return z.object({
    on: isoDate,
    name: z.string().trim().max(300),
    officiant: z.string().trim().max(200),
    occasionId: z.string().min(1).nullable(),
    details: forKind === "BAPTISM" ? baptismDetails : forKind === "WEDDING" ? weddingDetails : funeralDetails,
  });
}

export const noteSchema = z.object({ body: required(2000, "Write the note.") });
export const nextNumberSchema = z.object({ nextNumber: z.number().int() });
