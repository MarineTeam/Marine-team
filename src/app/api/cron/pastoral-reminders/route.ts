import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/cron-guard";
import { sendCareReminders } from "@/lib/pastoral-query";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * Daily: tells whoever's turn it is when a pastoral visit comes due, and the
 * leads and the rota a month, six months and a year after a death. Safe to
 * run twice — each reminder is claimed before it's sent.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const refused = cronGuard(request);
  if (refused) return refused;
  if (!(await isPluginEnabled("pastoral-care"))) {
    return NextResponse.json({ ranAt: new Date().toISOString(), skipped: "plugin off" });
  }
  return NextResponse.json({ ranAt: new Date().toISOString(), ...(await sendCareReminders()) });
}
