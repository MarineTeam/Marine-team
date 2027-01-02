import { cookies } from "next/headers";
import { z } from "zod";
import { ApiError } from "@/lib/api-guard";
import { KIOSK_COOKIE, LABEL_STOCK_KEYS } from "@/lib/checkin-kiosk";
import { kioskByToken } from "@/lib/checkin-kiosk-query";
import { requireDesk } from "@/lib/checkin-query";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";

/** Both halves on: check-in itself, and checking in at the door. */
export async function kioskEnabled(): Promise<boolean> {
  const [checkin, kiosk] = await Promise.all([isPluginEnabled("checkin"), isPluginEnabled("checkin-kiosk")]);
  return checkin && kiosk;
}

export async function ensureKioskEnabled(): Promise<void> {
  if (!(await kioskEnabled())) throw new ApiError(404, "not_found", "Not found");
}

/** Whoever works the desk — the same person who sets tablets up. */
export async function kioskAdmin() {
  await ensureKioskEnabled();
  return requireDesk();
}

/** The tablet making this request, or 401 so it shows its setup screen. */
export async function requireKiosk() {
  await ensureKioskEnabled();
  const kiosk = await kioskByToken((await cookies()).get(KIOSK_COOKIE)?.value);
  if (!kiosk) throw new ApiError(401, "not_set_up", "This tablet isn't set up for check-in.");
  return kiosk;
}

/** A member looking at their own family's code. */
export async function familyMember() {
  await ensureKioskEnabled();
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "unauthorized", "Sign in to see your family's code.");
  return user;
}

export const setupSchema = z.object({ code: z.string().trim().min(1).max(20) });

export const lookupSchema = z
  .object({
    scan: z.string().trim().min(1).max(200).optional(),
    phone: z.string().trim().min(1).max(30).optional(),
  })
  .refine((body) => Boolean(body.scan) !== Boolean(body.phone), { message: "A scan or a phone number" });

const ticket = z.string().min(10).max(1000);
const id = z.string().min(1).max(64);

export const kioskCheckInSchema = z.object({
  ticket,
  picks: z.array(z.object({ childId: id, sessionId: id })).min(1).max(12),
});

export const reprintSchema = z.object({ ticket, childId: id });

export const kioskSchema = z.object({
  name: z.string().trim().min(1).max(60),
  labelStock: z.enum(LABEL_STOCK_KEYS),
});

export const kioskPatchSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  labelStock: z.enum(LABEL_STOCK_KEYS).optional(),
  newCode: z.literal(true).optional(),
});
