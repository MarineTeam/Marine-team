import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/cron-guard";
import { notifyPromoted } from "@/lib/events";
import { sweepAllHolds } from "@/lib/tickets-query";

/**
 * Lets go of held places nobody paid for, and moves the waiting lists into
 * them.
 *
 * A backstop. Holds are normally let go within minutes — by the checkout
 * closing, by the next sign-up, by somebody opening the pay page — and this
 * catches the ones on events nothing has touched since, so a waiting list
 * never sits behind a place that nobody is going to pay for.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const refused = cronGuard(request);
  if (refused) return refused;
  const promoted = await sweepAllHolds(new Date());
  await notifyPromoted(promoted);
  return NextResponse.json({ ranAt: new Date().toISOString(), promoted: promoted.length });
}
