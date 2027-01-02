import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { cronGuard } from "@/lib/cron-guard";
import { isPluginEnabled } from "@/lib/plugins";
import { sermonDraftConfig } from "@/lib/sermon-drafts-api";
import { runWaiting } from "@/lib/sermon-drafts-query";

/**
 * Picks up drafts that didn't get written when they were asked for — the
 * function ran out of time, the server restarted — up to three attempts
 * each. Most nights there is nothing to do: a draft is normally written
 * straight after somebody asks for it.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Stop starting new drafts with this much of the run gone; one can take a couple of minutes. */
const BUDGET_MS = 120_000;

export async function GET(request: NextRequest) {
  try {
    const refused = cronGuard(request);
    if (refused) return refused;
    const config = sermonDraftConfig();
    if (!config || !(await isPluginEnabled("sermon-drafts"))) return NextResponse.json({ ok: true, skipped: true });
    const outcome = await runWaiting(config, BUDGET_MS);
    return NextResponse.json({ ranAt: new Date().toISOString(), ...outcome });
  } catch (error) {
    return errorResponse(error);
  }
}
