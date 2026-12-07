import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/cron-guard";
import { isPluginEnabled } from "@/lib/plugins";
import { sendReadingReminders } from "@/lib/reading-plans-query";

/**
 * The morning nudge for reading plans: one per person, naming today's
 * passages, only where they haven't already read them. Safe to run twice —
 * each enrolment is claimed for the day before anything is sent.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const refused = cronGuard(request);
  if (refused) return refused;
  if (!(await isPluginEnabled("reading-plans"))) {
    return NextResponse.json({ ranAt: new Date().toISOString(), skipped: "plugin off" });
  }
  return NextResponse.json({ ranAt: new Date().toISOString(), ...(await sendReadingReminders()) });
}
