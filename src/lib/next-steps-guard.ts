import { z } from "zod";
import { ensureCapability, ensureStaff } from "@/lib/permissions";

/**
 * Whoever keeps the people list: newcomers are people, most with no account,
 * and walking with them is the same pastoral job as the household records.
 */
export async function pathKeeper() {
  const user = await ensureStaff();
  await ensureCapability(user, "manage_people");
  return user;
}

export const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null));
