import { NextRequest, NextResponse } from "next/server";
import { chaseUnread } from "@/lib/concerns-query";
import { cronGuard } from "@/lib/cron-guard";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * Twice a day: reminds the leads about any concern nobody has opened in
 * twelve hours. Safe to run twice — each concern is claimed before anything
 * is sent.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const refused = cronGuard(request);
  if (refused) return refused;
  if (!(await isPluginEnabled("safeguarding-concerns"))) {
    return NextResponse.json({ ranAt: new Date().toISOString(), skipped: "plugin off" });
  }
  return NextResponse.json({ ranAt: new Date().toISOString(), ...(await chaseUnread()) });
}
