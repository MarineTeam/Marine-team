import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PayButton, WaitForPayment } from "@/components/pay-for-place";
import { eventWhen, holdEnds, notifyPromoted } from "@/lib/events";
import { formatMoney } from "@/lib/giving";
import { isPluginEnabled } from "@/lib/plugins";
import { holdIsLive, placesFor, TICKET_CURRENCY } from "@/lib/tickets";
import { hasLapsedHolds, payPageFor, sweepEvent } from "@/lib/tickets-query";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your place",
  robots: { index: false, follow: false },
};

/** "a•••@example.org": enough to recognise your own address, not enough to read somebody else's off a forwarded link. */
function masked(email: string): string {
  const [name, domain] = email.split("@");
  return domain ? `${name.slice(0, 1)}•••@${domain}` : "your address";
}

const money = (pence: number) => formatMoney(pence, TICKET_CURRENCY, "en-GB");

/**
 * Where a paid place is paid for, and where the payment page sends people
 * back to.
 *
 * Reached by a link rather than by signing in, because most people buying a
 * ticket to a carol concert have no account and shouldn't need one. The link
 * is the authority, as an unsubscribe link's is; it is redacted from error
 * reports (SECRET_ROUTES) and kept out of search engines.
 */
export default async function PayPage(props: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  if (!(await isPluginEnabled("events"))) notFound();
  const [{ token }, { paid: back }] = await Promise.all([props.params, props.searchParams]);
  if (token.length > 100) notFound();

  let found = await payPageFor(token);
  if (!found) notFound();
  // A hold that lapsed with nobody looking is let go here, so the page — and
  // the next person on the waiting list — hear about it now.
  if (await hasLapsedHolds(found.registration.eventId)) {
    await notifyPromoted(await sweepEvent(found.registration.eventId));
    found = await payPageFor(token);
    if (!found) notFound();
  }

  const { registration, position } = found;
  const { event } = registration;
  const places = placesFor(registration.guests);
  const placesText = places === 1 ? "1 place" : `${places} places`;
  const live = holdIsLive(registration, new Date());

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-16">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{event.title}</h1>
        <p className="mt-1 text-sm text-sec">{eventWhen(event)}</p>
        {event.location && <p className="text-sm text-sec">{event.location}</p>}
      </div>

      <div className="space-y-3 rounded-lg border border-sep p-4">
        <p className="text-sm text-sec">
          {registration.name} · {placesText} · {masked(registration.email)}
        </p>

        {registration.status === "GOING" && (
          <>
            <p className="font-medium text-ink">
              {back ? "Thank you — you're booked." : "✓ You're booked."}
            </p>
            {position.paid > 0 && <p className="text-sm text-sec">Paid {money(position.paid)}.</p>}
          </>
        )}

        {registration.status === "HELD" && live && back && <WaitForPayment />}

        {registration.status === "HELD" && live && !back && (
          <>
            <p className="text-ink">
              {registration.promotedAt ? "A place has opened up, and it's" : "Your place is"} being held for you until{" "}
              <strong>{holdEnds(registration.heldUntil as Date)}</strong>.
            </p>
            <PayButton token={token} label={`Pay ${money(position.outstanding)}`} />
            <p className="text-xs text-ter">
              You pay on the payment processor&apos;s own page. Your card details never reach the church&apos;s app.
            </p>
          </>
        )}

        {registration.status === "WAITLIST" && (
          <p className="text-ink">
            You&apos;re on the waiting list. If a place opens up we&apos;ll hold it for you and send you a link to pay.
          </p>
        )}

        {(registration.status === "CANCELLED" || (registration.status === "HELD" && !live)) && (
          <>
            <p className="text-ink">
              {position.refundDue > 0
                ? registration.paidAt
                  ? "This place was cancelled after it was paid for. The organisers can see that your money is due back."
                  : "Your payment arrived after this place had gone, so it isn't booked. The organisers can see that your money is due back."
                : position.refunded > 0
                  ? `This place was cancelled, and ${money(position.refunded)} has been refunded.`
                  : "This place is no longer being held."}
            </p>
            <Link href={`/events/${event.slug}`} className="text-sm text-accent hover:underline">
              See the event
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
