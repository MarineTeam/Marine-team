import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { courseRunner, keepsRoll } from "@/lib/courses-guard";
import { courseForAdmin, takeRegister } from "@/lib/courses-query";

const schema = z.object({
  sessionId: z.string().min(1),
  marks: z.array(z.object({ enrolmentId: z.string().min(1), present: z.boolean() })).min(1).max(1000),
});

/** The register for one session. */
export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await courseRunner();
    const { id } = await context.params;
    const { sessionId, marks } = schema.parse(await request.json());
    await takeRegister(id, sessionId, marks, user.email);
    return NextResponse.json(await courseForAdmin(id, await keepsRoll(user)));
  } catch (error) {
    return errorResponse(error);
  }
}
