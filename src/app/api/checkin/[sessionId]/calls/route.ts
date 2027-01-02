import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { CALL_REASONS } from "@/lib/checkin-calls";
import { ensureCallsEnabled } from "@/lib/checkin-calls-guard";
import { callParent, callsForSession } from "@/lib/checkin-calls-query";
import { requireDesk } from "@/lib/checkin-query";

export const dynamic = "force-dynamic";

/** Every call in the room, for the register. */
export async function GET(_request: NextRequest, context: { params: Promise<{ sessionId: string }> }) {
  try {
    await ensureCallsEnabled();
    await requireDesk();
    const { sessionId } = await context.params;
    return NextResponse.json({ calls: await callsForSession(sessionId) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

const schema = z.object({ childId: z.string().min(1).max(60), reason: z.enum(CALL_REASONS) });

/** Calls a child's grown-ups, or calls them again. */
export async function POST(request: NextRequest, context: { params: Promise<{ sessionId: string }> }) {
  try {
    await ensureCallsEnabled();
    const user = await requireDesk();
    const { sessionId } = await context.params;
    const { childId, reason } = schema.parse(await request.json());
    return NextResponse.json(await callParent({ sessionId, childId, reason, byEmail: user.email }), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
