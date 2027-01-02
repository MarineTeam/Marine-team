import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, errorResponse } from "@/lib/api-guard";
import { courseRunner, keepsRoll } from "@/lib/courses-guard";
import { addToRoll, courseForAdmin } from "@/lib/courses-query";

const schema = z.object({ enrolmentIds: z.array(z.string().min(1)).min(1).max(500) });

/**
 * Adds people who finished to the membership roll. Running a course isn't
 * enough: this is for whoever keeps the roll.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await courseRunner();
    if (!(await keepsRoll(user))) throw new ApiError(403, "forbidden", "Only whoever keeps the membership roll can add people to it.");
    const { id } = await context.params;
    const { enrolmentIds } = schema.parse(await request.json());
    const results = await addToRoll(id, enrolmentIds, user);
    return NextResponse.json({ results, course: await courseForAdmin(id, true) });
  } catch (error) {
    return errorResponse(error);
  }
}
