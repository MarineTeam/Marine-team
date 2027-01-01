import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/cron-guard";
import { isPluginEnabled } from "@/lib/plugins";
import { sendSignupReminders } from "@/lib/signups-query";

/**
 * The afternoon before: one reminder to everybody with a place in a slot
 * that is tomorrow. Safe to run twice — each place is claimed before
 * anything is sent.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const refused = cronGuard(request);
  if (refused) return refused;
  if (!(await isPluginEnabled("signups"))) {
    return NextResponse.json({ ranAt: new Date().toISOString(), skipped: "plugin off" });
  }
  return NextResponse.json({ ranAt: new Date().toISOString(), ...(await sendSignupReminders()) });
}
