import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { meetingSecretary } from "@/lib/meetings-admin-guard";
import { recordProxy } from "@/lib/meetings-query";

/** A proxy form handed in on paper, under the same rules as one given online. */
const schema = z.object({
  grantorId: z.string().min(1).max(40),
  holderId: z.string().min(1).max(40).nullable(),
});

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await meetingSecretary();
    const { id } = await context.params;
    const { grantorId, holderId } = schema.parse(await request.json());
    await recordProxy(id, grantorId, holderId);
    await logAudit(user.email, holderId ? "record-proxy" : "remove-proxy", "meeting", id, grantorId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
