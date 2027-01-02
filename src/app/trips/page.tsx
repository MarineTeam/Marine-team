import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/giving";
import { isPluginEnabled } from "@/lib/plugins";
import { longDate, STATUS_LABELS } from "@/lib/trips";
import { myTrips, openTrips, tripsILead } from "@/lib/trips-query";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Trips away" };

const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");

/** The trips that are up, the ones a parent's children are on, and the ones somebody leads. */
export default async function TripsPage() {
  if (!(await isPluginEnabled("trips"))) notFound();
  const user = await getCurrentUser();
  const [trips, mine, leading] = await Promise.all([openTrips(), user ? myTrips(user) : [], user ? tripsILead(user) : []]);

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Trips away</h1>
        <p className="mt-1 text-sm text-sec">Youth trips, days out and weekends away. Sign up here, with everything the leaders need to know.</p>
      </div>

      {leading.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-ink">Trips you&apos;re leading</h2>
          <ul className="divide-y divide-sep rounded-lg border border-sep">
            {leading.map((trip) => (
              <li key={trip.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <span className="font-medium text-ink">{trip.title}</span> <span className="text-sec">· {trip.when}</span>
                  {!trip.cleared && <span className="mt-0.5 block text-xs text-amber-700 dark:text-amber-400">{trip.reason} You&apos;ll see the children&apos;s details once it&apos;s sorted.</span>}
                </span>
                {trip.cleared && (
                  <Link href={`/trips/lead/${trip.id}`} className="rounded-md border border-sep px-3 py-1.5 text-ink hover:bg-hover">
                    Register and details
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-ink">Your children&apos;s trips</h2>
          <ul className="divide-y divide-sep rounded-lg border border-sep">
            {mine.map((row) => (
              <li key={row.id}>
                <Link href={`/trips/${row.trip.slug}`} className="block px-4 py-3 text-sm hover:bg-hover">
                  <span className="font-medium text-ink">{row.childName}</span>
                  <span className="text-sec"> · {row.trip.title}, {row.trip.when} · {STATUS_LABELS[row.status]}</span>
                  {row.status === "PLACE" && row.owed > 0 && (
                    <span className={`block text-xs ${row.dueNow > 0 ? "text-amber-700 dark:text-amber-400" : "text-sec"}`}>
                      {row.dueNow > 0
                        ? `${money(row.dueNow)} due now`
                        : row.next
                          ? `Next: ${money(row.next.amount)} by ${longDate(row.next.dueOn)}`
                          : `${money(row.owed)} to pay`}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">Coming up</h2>
        {trips.length === 0 ? (
          <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">No trips are open just now.</p>
        ) : (
          <ul className="space-y-3">
            {trips.map((trip) => (
              <li key={trip.id}>
                <Link href={`/trips/${trip.slug}`} className="block rounded-lg border border-sep p-4 hover:bg-hover">
                  <p className="font-semibold text-ink">{trip.title}</p>
                  <p className="text-sm text-sec">
                    {trip.when}
                    {trip.ages ? ` · ${trip.ages}` : ""}
                    {trip.venue ? ` · ${trip.venue}` : ""}
                  </p>
                  {trip.summary && <p className="mt-1 text-sm text-ink">{trip.summary}</p>}
                  <p className="mt-1 text-xs text-sec">
                    {trip.price > 0 ? money(trip.price) : "Free"}
                    {trip.placesLeft !== null ? ` · ${trip.placesLeft === 0 ? "full — waiting list" : `${trip.placesLeft} ${trip.placesLeft === 1 ? "place" : "places"} left`}` : ""}
                    {trip.open ? ` · sign up by ${longDate(trip.closesOn)}` : " · sign-up has closed"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
