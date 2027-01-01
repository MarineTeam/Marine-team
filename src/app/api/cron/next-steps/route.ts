import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { cronGuard } from "@/lib/cron-guard";
import { raiseStalls, refresh } from "@/lib/next-steps-query";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * Ticks what yesterday's records show — somebody joined a group, went on a
 * rota — and raises a follow-up for anybody who has sat on a step longer
 * than it allows. Safe to run twice: ticks are keyed on (newcomer, step)
 * and follow-ups on (source, reference).
 */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const refused = cronGuard(request);
    if (refused) return refused;
    if (!(await isPluginEnabled("next-steps"))) return NextResponse.json({ ok: true, skipped: true });
    const ticks = await refresh();
    const stalls = await raiseStalls();
    return NextResponse.json({ ranAt: new Date().toISOString(), ...ticks, ...stalls });
  } catch (error) {
    return errorResponse(error);
  }
}
