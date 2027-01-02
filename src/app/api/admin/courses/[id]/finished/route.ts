import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { courseRunner, keepsRoll } from "@/lib/courses-guard";
import { courseForAdmin, markFinished } from "@/lib/courses-query";

const schema = z.object({ enrolmentId: z.string().min(1), finished: z.boolean() });

/** Marks somebody finished, or takes it back. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await courseRunner();
    const { id } = await context.params;
    const { enrolmentId, finished } = schema.parse(await request.json());
    await markFinished(id, enrolmentId, finished, user.email);
    return NextResponse.json(await courseForAdmin(id, await keepsRoll(user)));
  } catch (error) {
    return errorResponse(error);
  }
}
