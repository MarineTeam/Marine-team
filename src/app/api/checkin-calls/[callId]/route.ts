import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { ensureCallsEnabled } from "@/lib/checkin-calls-guard";
import { answerCall, callForParent } from "@/lib/checkin-calls-query";
import { getCurrentUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

async function grownUp() {
  await ensureCallsEnabled();
  const user = await getCurrentUser();
  if (!user) return null;
  return user;
}

/** The call, for one of the child's grown-ups. */
export async function GET(_request: NextRequest, context: { params: Promise<{ callId: string }> }) {
  try {
    const user = await grownUp();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { callId } = await context.params;
    return NextResponse.json(await callForParent(callId, user), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

/** "On my way." */
export async function POST(_request: NextRequest, context: { params: Promise<{ callId: string }> }) {
  try {
    const user = await grownUp();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { callId } = await context.params;
    return NextResponse.json(await answerCall(callId, user));
  } catch (error) {
    return errorResponse(error);
  }
}
