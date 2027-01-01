import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { MAX_STEPS } from "@/lib/next-steps";
import { optionalText, pathKeeper } from "@/lib/next-steps-guard";
import { listSteps, refresh, saveSteps } from "@/lib/next-steps-query";

/** The path itself: its steps, in order, and how each one ticks. */
export async function GET() {
  try {
    await pathKeeper();
    return NextResponse.json({ steps: await listSteps() });
  } catch (error) {
    return errorResponse(error);
  }
}

const schema = z.object({
  steps: z
    .array(
      z.object({
        id: z.string().max(40).nullish(),
        title: z.string().trim().min(1, "Every step needs a name.").max(120),
        detail: optionalText(1000),
        check: z.enum(["MANUAL", "ACCOUNT", "EVENT", "GROUP", "SERVING", "MEMBER"]),
        eventId: z.string().max(40).nullish().transform((value) => value || null),
        nudgeAfterDays: z.number().int().min(1).max(730).nullish().transform((value) => value ?? null),
      }),
    )
    .max(MAX_STEPS),
});

export async function PUT(request: NextRequest) {
  try {
    const user = await pathKeeper();
    const { steps } = schema.parse(await request.json());
    await saveSteps(steps);
    // A new automatic step may already be done by people on the path.
    await refresh();
    await logAudit(user.email, "update", "next-steps", null, `${steps.length} steps`);
    return NextResponse.json({ steps: await listSteps() });
  } catch (error) {
    return errorResponse(error);
  }
}
