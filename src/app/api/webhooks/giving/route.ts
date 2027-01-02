import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { notifyPromoted } from "@/lib/events";
import { isPluginEnabled } from "@/lib/plugins";
import { notifySubscribers } from "@/lib/push";
import { readCheckout, readRefund, webhookIsAuthentic } from "@/lib/giving";
import { markRefunded, recordIncoming } from "@/lib/giving-query";
import { isTicketSession, readChargeRefund, readTicketCheckout, readTicketExpiry } from "@/lib/tickets";
import { checkoutClosed, markTicketRefunded, recordTicketPayment } from "@/lib/tickets-query";
import { isTripSession, readTripCheckout } from "@/lib/trips";
import { markTripRefunded, recordTripPayment } from "@/lib/trips-query";

/**
 * What the payment processor tells us happened.
 *
 * The only unauthenticated write in the giving feature, and the only one that
 * needs to be: nobody is signed in when a webhook arrives. Three things stand
 * in for a session, and all three are needed —
 *
 *   1. the signature, checked against `GIVING_WEBHOOK_SECRET` over the *raw*
 *      body (parsing first and re-serialising changes bytes and breaks it);
 *   2. the timestamp in that signature, which stops a captured delivery being
 *      replayed tomorrow;
 *   3. the unique reference on the gift, which stops it being replayed now —
 *      every processor retries, and a retry that records a second gift tells
 *      somebody they gave twice what they did.
 *
 * With no secret configured this answers 503 and records nothing. An
 * unconfigured deployment must not be an open endpoint for inventing income.
 *
 * Paid events' tickets arrive here too — a church has one payment account,
 * and asking it to point two endpoints at one app is asking for one of them
 * to be forgotten. Tickets are told apart by what the checkout was opened
 * with (lib/tickets.ts), and are recorded even if the Paid events switch has
 * since been turned off: the money arrived, so the accounts say so.
 */
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const [giving, tickets, trips] = await Promise.all([
      isPluginEnabled("giving"),
      isPluginEnabled("paid-events"),
      isPluginEnabled("trips"),
    ]);
    if (!giving && !tickets && !trips) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const secret = process.env.GIVING_WEBHOOK_SECRET;
    if (!secret) {
      console.error("GIVING_WEBHOOK_SECRET is not set; refusing giving webhooks");
      return NextResponse.json({ error: "Giving is not configured." }, { status: 503 });
    }

    // Raw, because the signature is over these exact bytes.
    const body = await request.text();
    if (
      !webhookIsAuthentic({ body, header: request.headers.get("stripe-signature"), secret })
    ) {
      return NextResponse.json({ error: "Bad signature" }, { status: 400 });
    }

    let event: unknown;
    try {
      event = JSON.parse(body);
    } catch {
      return NextResponse.json({ error: "Bad body" }, { status: 400 });
    }

    // A payment towards a youth trip: recorded whatever the switch says now,
    // as tickets are, because the money arrived.
    const tripPayment = readTripCheckout(event);
    if (tripPayment) {
      const outcome = await recordTripPayment(tripPayment);
      if (outcome.recorded && outcome.parentId && outcome.trip) {
        await notifySubscribers(
          { title: `Payment received: ${outcome.trip.title}`, body: "Thank you — it's on the trip's page.", url: `/trips/${outcome.trip.slug}` },
          [outcome.parentId],
        );
      }
      return NextResponse.json({ ok: true, recorded: outcome.recorded });
    }
    if (isTripSession((event as { data?: { object?: unknown } } | null)?.data?.object)) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const ticket = readTicketCheckout(event);
    if (ticket) {
      const outcome = await recordTicketPayment(ticket);
      if (outcome.confirmed?.registration.userId) {
        const { registration, event: booked } = outcome.confirmed;
        await notifySubscribers(
          { title: `You're booked: ${booked.title}`, body: "Payment received — we'll see you there.", url: `/events/${booked.slug}` },
          [registration.userId as string],
        );
      }
      await notifyPromoted(outcome.promoted);
      return NextResponse.json({ ok: true, recorded: outcome.recorded, confirmed: Boolean(outcome.confirmed) });
    }

    const expired = readTicketExpiry(event);
    if (expired) {
      await notifyPromoted(await checkoutClosed(expired.registrationId, expired.checkoutId));
      return NextResponse.json({ ok: true, closed: true });
    }

    // Anything else about a ticket checkout — completed but not yet paid, a
    // bank debit that failed — needs nothing: an unpaid hold simply lapses.
    if (isTicketSession((event as { data?: { object?: unknown } } | null)?.data?.object)) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    // A refund names the payment. Tickets keep that; gifts keep it since the
    // fix that came with tickets, and older gifts can be found by the charge.
    const charge = readChargeRefund(event);
    if (charge) {
      if (await markTicketRefunded(charge.references, charge.refunded)) {
        return NextResponse.json({ ok: true, refunded: true });
      }
      if (await markTripRefunded(charge.references, charge.refunded)) {
        return NextResponse.json({ ok: true, refunded: true });
      }
      let matched = false;
      for (const reference of charge.references) matched = (await markRefunded(reference)) || matched;
      return NextResponse.json({ ok: true, refunded: matched });
    }

    const gift = readCheckout(event);
    if (gift) {
      // Not 200 while giving is off, as before tickets shared this endpoint:
      // the processor retries, and switching giving back on picks it up.
      if (!giving) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const outcome = await recordIncoming(gift);
      return NextResponse.json({ ok: true, recorded: outcome.recorded });
    }

    const refunded = readRefund(event);
    if (refunded) {
      return NextResponse.json({ ok: true, refunded: await markRefunded(refunded) });
    }

    // Everything else the processor sends is acknowledged and ignored: an
    // endpoint that 400s on an event it doesn't care about gets disabled.
    return NextResponse.json({ ok: true, ignored: true });
  } catch (error) {
    return errorResponse(error);
  }
}
