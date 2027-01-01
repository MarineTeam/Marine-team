import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/giving";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { TICKET_CURRENCY } from "@/lib/tickets";
import { refundRegistration } from "@/lib/tickets-query";

/**
 * Refunds what is due back on one sign-up — never more (see `positionOf`).
 *
 * The refund goes through the processor and is recorded at once; the
 * processor's own report of it, through the webhook, then agrees with it.
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string; registrationId: string }> },
) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_events");
    const { id, registrationId } = await context.params;
    const registration = await prisma.eventRegistration.findFirst({
      where: { id: registrationId, eventId: id },
      select: { id: true, name: true },
    });
    if (!registration) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const refunded = await refundRegistration(registration.id);
    await logAudit(
      user.email,
      "update",
      "event-registration",
      registration.id,
      `Refunded ${formatMoney(refunded, TICKET_CURRENCY, "en-GB")} to ${registration.name}`,
    );
    return NextResponse.json({ ok: true, refunded });
  } catch (error) {
    return errorResponse(error);
  }
}
