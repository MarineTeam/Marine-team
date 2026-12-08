import { NextRequest, NextResponse } from "next/server";
import { sendNextBatch } from "@/lib/broadcast-send";
import { cronGuard } from "@/lib/cron-guard";
import { emailConfigured } from "@/lib/email";
import { isPluginEnabled } from "@/lib/plugins";
import { isSendDay } from "@/lib/weekly-email";
import { startThisWeek, weeklySettings } from "@/lib/weekly-email-query";

/**
 * "This week at …", on the chosen day.
 *
 * Runs every morning at 06:30 UTC (see vercel.json — daily is the most the
 * hosting plan allows) and does nothing unless today is the day. On the day,
 * it puts the week's email together, freezes who it goes to, and sends for as
 * long as the function may run. Whatever is left is finished overnight by the
 * broadcasts sweep, which already finishes any send left half-done — a weekly
 * email is a kind of broadcast, so it is in that list too.
 *
 * Safe to run twice: the second run finds this week's email and carries on
 * with it, never starting another.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BUDGET_MS = 50_000;

export async function GET(request: NextRequest) {
  const refused = cronGuard(request);
  if (refused) return refused;

  const now = new Date();
  if (!(await isPluginEnabled("weekly-email"))) return NextResponse.json({ ranAt: now, skipped: "switched off" });
  if (!emailConfigured()) return NextResponse.json({ ranAt: now, skipped: "email isn't set up" });

  const settings = await weeklySettings();
  // `?force=1` sends today whatever the day, for a church trying it out —
  // still behind the cron secret, and still one per week.
  const forced = request.nextUrl.searchParams.get("force") === "1";
  if (!forced && !isSendDay(now, settings.weekday)) {
    return NextResponse.json({ ranAt: now, skipped: "not the day" });
  }

  const started = await startThisWeek(now);
  if (started.broadcastId === null) return NextResponse.json({ ranAt: now, skipped: started.reason });

  const begun = Date.now();
  const totals = { sent: 0, failed: 0, remaining: 0 };
  let progress;
  do {
    progress = await sendNextBatch(started.broadcastId, { budgetMs: BUDGET_MS - (Date.now() - begun) });
    totals.sent += progress.sent;
    totals.failed += progress.failed;
    totals.remaining = progress.remaining;
  } while (!progress.finished && progress.attempted > 0 && Date.now() - begun < BUDGET_MS);

  return NextResponse.json({ ranAt: now, broadcastId: started.broadcastId, created: started.created, ...totals });
}
