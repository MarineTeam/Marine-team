import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/cron-guard";
import { isPluginEnabled } from "@/lib/plugins";
import { remindTomorrow } from "@/lib/courses-query";

/**
 * The afternoon before: everybody on a course is reminded about tomorrow's
 * session. Safe to run twice — each session is claimed before anything is sent.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const refused = cronGuard(request);
  if (refused) return refused;
  if (!(await isPluginEnabled("courses"))) {
    return NextResponse.json({ ranAt: new Date().toISOString(), skipped: "plugin off" });
  }
  return NextResponse.json({ ranAt: new Date().toISOString(), ...(await remindTomorrow()) });
}
