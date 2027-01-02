import { z } from "zod";
import { ApiError } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { isIsoDate } from "@/lib/dates";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * The plugin on, and somebody signed in. Whether they are a lead is for the
 * query to decide, concern by concern — the answer to "not yours" and "no
 * such concern" is the same 404.
 */
export async function concernUser() {
  if (!(await isPluginEnabled("safeguarding-concerns"))) throw new ApiError(404, "not_found", "Not found");
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "signed_out", "Sign in first.");
  return user;
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null));

export const raiseSchema = z.object({
  about: z.enum(["CHILD", "ADULT", "UNSURE"]),
  subjectName: text(200),
  aboutWorker: z.boolean(),
  immediateDanger: z.boolean(),
  happenedOn: z.string().refine(isIsoDate, "Not a date").nullable(),
  place: text(200),
  account: z.string().max(20000),
  othersAware: text(2000),
  reporterContact: text(200),
  recipients: z.array(z.string().min(1)).max(20),
});
