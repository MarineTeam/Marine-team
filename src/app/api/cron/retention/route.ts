import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/cron-guard";
import { applyRetention } from "@/lib/retention-query";

/**
 * Deletes what is past the period the church chose for it, every night.
 *
 * With no periods set — the state every site starts in — this deletes
 * nothing: a deploy never removes anybody's data; a person choosing a period
 * at /admin/retention does.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const refused = cronGuard(request);
  if (refused) return refused;
  const done = await applyRetention(new Date(), null);
  return NextResponse.json({ ranAt: new Date().toISOString(), deleted: done });
}
