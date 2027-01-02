import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { ensureCallsEnabled, ensureScreenViewer } from "@/lib/checkin-calls-guard";
import { screenCalls } from "@/lib/checkin-calls-query";

export const dynamic = "force-dynamic";

/** Codes and rooms for the screen in church. */
export async function GET() {
  try {
    await ensureCallsEnabled();
    await ensureScreenViewer();
    return NextResponse.json({ calls: await screenCalls() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
