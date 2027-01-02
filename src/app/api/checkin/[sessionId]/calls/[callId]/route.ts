import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { ensureCallsEnabled } from "@/lib/checkin-calls-guard";
import { clearCall } from "@/lib/checkin-calls-query";
import { requireDesk } from "@/lib/checkin-query";

/** Sorted: the desk takes the call off the screen. */
export async function DELETE(_request: NextRequest, context: { params: Promise<{ sessionId: string; callId: string }> }) {
  try {
    await ensureCallsEnabled();
    const user = await requireDesk();
    const { sessionId, callId } = await context.params;
    await clearCall(sessionId, callId, user.email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
