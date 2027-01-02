import { z } from "zod";
import { ApiError } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { isIsoDate } from "@/lib/dates";
import { careRole } from "@/lib/pastoral-query";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * The plugin on, signed in, and on the care team. Anybody else gets a 404, as
 * if there were no list — whether there is one is itself worth keeping quiet.
 */
export async function careUser() {
  if (!(await isPluginEnabled("pastoral-care"))) throw new ApiError(404, "not_found", "Not found");
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "signed_out", "Sign in first.");
  const role = await careRole(user);
  if (!role) throw new ApiError(404, "not_found", "Not found");
  return { user, role };
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null));

const isoDate = z.string().refine(isIsoDate, "Not a date");

export const caseFieldsSchema = z.object({
  situation: z.enum(["HOSPITAL", "HOUSEBOUND", "CARE_HOME", "BEREAVED", "ILLNESS", "OTHER"]),
  startedOn: isoDate,
  whereToVisit: text(500),
  forVisitors: text(2000),
  visitEveryDays: z.number().int(),
  communionEveryDays: z.number().int().nullable(),
  bereavementOn: isoDate.nullable(),
  rota: z.array(z.string().min(1)).max(20),
});

export const openCaseSchema = caseFieldsSchema.extend({
  personId: z.string().min(1).nullish().transform((value) => value ?? null),
  name: text(200),
  note: text(5000),
});

export const caseChangeSchema = z.discriminatedUnion("action", [
  caseFieldsSchema.extend({ action: z.literal("update") }),
  z.object({ action: z.literal("close"), note: text(5000) }),
  z.object({ action: z.literal("reopen") }),
]);

export const visitSchema = z.object({
  visitedOn: isoDate,
  communion: z.boolean(),
  note: text(2000),
  forLeads: text(5000),
});

export const noteSchema = z.object({ body: z.string().trim().min(1, "Write something first.").max(5000) });
