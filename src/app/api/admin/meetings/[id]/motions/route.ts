import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { meetingSecretary, motionInput, motionSchema } from "@/lib/meetings-admin-guard";
import { addMotion } from "@/lib/meetings-query";

/** Adding a motion or an election to a meeting's business. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await meetingSecretary();
    const { id } = await context.params;
    const input = motionInput(motionSchema.parse(await request.json()));
    const motion = await addMotion(id, input);
    await logAudit(user.email, "add-motion", "meeting", id, input.title);
    return NextResponse.json({ motion }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
