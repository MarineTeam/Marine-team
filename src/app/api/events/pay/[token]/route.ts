import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { isPluginEnabled } from "@/lib/plugins";
import { notifyPromoted } from "@/lib/events";
import { hasLapsedHolds, paidEventsReady, startCheckout, sweepEvent } from "@/lib/tickets-query";
import { prisma } from "@/lib/db";

/**
 * Opens a checkout for a held place, from the pay page.
 *
 * The token is the authority, as an unsubscribe link's is: whoever has the
 * link can pay for the place, which is harmless, and can do nothing else —
 * not cancel it, not change it, not see more than the page shows.
 */
export const dynamic = "force-dynamic";

export async function POST(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  try {
    if (!(await isPluginEnabled("events"))) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { token } = await context.params;
    const registration = await prisma.eventRegistration.findUnique({
      where: { payToken: token },
      select: { id: true, eventId: true },
    });
    if (!registration) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (!(await paidEventsReady())) {
      return NextResponse.json(
        { error: "Paying online isn't available at the moment. The church office can help." },
        { status: 503 },
      );
    }

    // Let a lapsed hold go before deciding whether this one is still live, so
    // somebody arriving too late moves the waiting list on as they're told.
    if (await hasLapsedHolds(registration.eventId)) {
      await notifyPromoted(await sweepEvent(registration.eventId));
    }
    return NextResponse.json({ url: await startCheckout(registration.id) });
  } catch (error) {
    return errorResponse(error);
  }
}
