import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { meetingSecretary, motionInput, motionSchema } from "@/lib/meetings-admin-guard";
import { closeMotion, deleteMotion, editMotion, openMotion } from "@/lib/meetings-query";

/**
 * One motion: changing it while it's a draft, opening the vote, and closing
 * it with the hands counted in the room.
 */
type Context = { params: Promise<{ id: string; motionId: string }> };

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), overrideQuorum: z.boolean().default(false) }),
  z.object({ action: z.literal("close"), roomCounts: z.record(z.string(), z.unknown()).default({}) }),
]);

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = await meetingSecretary();
    const { id, motionId } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    if (body.action === undefined) {
      await editMotion(id, motionId, motionInput(motionSchema.parse(body)));
      return NextResponse.json({ ok: true });
    }
    const action = actionSchema.parse(body);
    if (action.action === "open") {
      await openMotion(id, motionId, action.overrideQuorum);
      await logAudit(user.email, action.overrideQuorum ? "open-vote-without-quorum" : "open-vote", "motion", motionId, id);
      return NextResponse.json({ ok: true });
    }
    const closed = await closeMotion(id, motionId, action.roomCounts);
    await logAudit(user.email, "close-vote", "motion", motionId, closed.line);
    return NextResponse.json(closed);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const user = await meetingSecretary();
    const { id, motionId } = await context.params;
    await deleteMotion(id, motionId);
    await logAudit(user.email, "delete-motion", "motion", motionId, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
