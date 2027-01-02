import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/current-user";
import { MAX_PASSENGERS, MAX_SEATS } from "@/lib/lifts";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";

/** The gate in front of every member's lifts route: the plugin on, and somebody signed in. */
export async function liftsMember() {
  if (!(await isPluginEnabled("lifts"))) {
    return { refused: NextResponse.json({ error: "Not found" }, { status: 404 }) } as const;
  }
  const user = await getCurrentUser();
  if (!user) return { refused: NextResponse.json({ error: "Sign in first." }, { status: 401 }) } as const;
  return { user } as const;
}

/**
 * Whoever keeps the people list and the safeguarding records: the areas and
 * the clearance a driver needs are pastoral decisions, the same hands as
 * /admin/safeguarding.
 */
export async function liftsKeeper() {
  const user = await ensureStaff();
  await ensureCapability(user, "manage_people");
  return user;
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null));

export const offerSchema = z.object({
  areaId: z.string().min(1),
  seats: z.number().int().min(1).max(MAX_SEATS),
  note: text(300),
  contact: text(200),
  active: z.boolean().default(true),
});

export const requestSchema = z.object({
  areaId: z.string().min(1),
  passengers: z.number().int().min(1).max(MAX_PASSENGERS),
  withChild: z.boolean().default(false),
  withAdultAtRisk: z.boolean().default(false),
  note: text(300),
  pickup: text(300),
  contact: text(200),
  active: z.boolean().default(true),
});
