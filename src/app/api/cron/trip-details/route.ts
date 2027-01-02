import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/cron-guard";
import { wipeTripDetails } from "@/lib/trips-query";

/**
 * Clears children's medical, dietary and emergency-contact details from each
 * trip once its day for that comes, every night. Not a retention setting:
 * nobody has to choose it for it to happen.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const refused = cronGuard(request);
  if (refused) return refused;
  return NextResponse.json({ ranAt: new Date().toISOString(), trips: await wipeTripDetails() });
}
