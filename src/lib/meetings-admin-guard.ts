import { z } from "zod";
import { ApiError } from "@/lib/api-guard";
import { parseCandidates } from "@/lib/meetings";
import type { MotionInput } from "@/lib/meetings-query";
import { ensureCapability, ensureStaff } from "@/lib/permissions";

/** Whoever runs members' meetings: the church secretary, usually. */
export async function meetingSecretary() {
  const user = await ensureStaff();
  await ensureCapability(user, "run_meetings");
  return user;
}

export const motionSchema = z.object({
  title: z.string().trim().min(1, "Give the motion a title.").max(300),
  text: z
    .string()
    .max(5000)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null)),
  kind: z.enum(["RESOLUTION", "ELECTION"]),
  candidates: z.string().max(5000).default(""),
  seats: z.number().int().min(1).max(30).default(1),
  threshold: z.enum(["SIMPLE", "TWO_THIRDS"]).default("SIMPLE"),
});

/** A motion as the form sent it, with the candidates read one per line. */
export function motionInput(body: z.infer<typeof motionSchema>): MotionInput {
  let candidates: string[] = [];
  if (body.kind === "ELECTION") {
    const parsed = parseCandidates(body.candidates);
    if (!parsed.ok) throw new ApiError(400, "bad_candidates", parsed.message);
    candidates = parsed.candidates;
  }
  return { title: body.title, text: body.text, kind: body.kind, candidates, seats: body.seats, threshold: body.threshold };
}
