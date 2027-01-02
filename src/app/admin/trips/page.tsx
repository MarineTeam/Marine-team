import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api-guard";
import { formatMoney } from "@/lib/giving";
import { isPluginEnabled } from "@/lib/plugins";
import { tripsAdmin } from "@/lib/trips-guard";
import { tripList } from "@/lib/trips-query";

export const dynamic = "force-dynamic";

const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");

/** Every trip, coming up first, with who's going and what's come in. */
export default async function AdminTripsPage() {
  await tripsAdmin().catch((error) => {
    if (error instanceof ApiError) notFound();
    throw error;
  });
  const [trips, on] = await Promise.all([tripList(), isPluginEnabled("trips")]);
  const coming = trips.filter((trip) => !trip.over).reverse();
  const past = trips.filter((trip) => trip.over);

  const row = (trip: (typeof trips)[number]) => (
    <li key={trip.id}>
      <Link href={`/admin/trips/${trip.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-hover">
        <span>
          <span className="font-medium text-ink">{trip.title}</span>
          {!trip.published && <span className="ml-2 rounded bg-chip px-1.5 py-0.5 text-xs text-sec">Not up yet</span>}
          <span className="block text-sec">{trip.when}</span>
        </span>
        <span className="text-right text-xs text-sec">
          {trip.placed}
          {trip.places !== null ? ` of ${trip.places}` : ""} going
          {trip.waiting ? ` · ${trip.waiting} waiting` : ""} · {trip.leaders} {trip.leaders === 1 ? "leader" : "leaders"}
          <span className="block">{money(trip.taken)} in</span>
        </span>
      </Link>
    </li>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Youth trips</h1>
          {!on && <p className="text-sm text-sec">The page at /trips is switched off, so parents can&apos;t sign up yet. Switch it on under Plugins.</p>}
        </div>
        <Link href="/admin/trips/new" className="btn-primary rounded-md px-3 py-1.5 text-sm text-white">
          New trip
        </Link>
      </div>
      {trips.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">No trips yet.</p>
      ) : (
        <>
          {coming.length > 0 && <ul className="divide-y divide-sep rounded-lg border border-sep">{coming.map(row)}</ul>}
          {past.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-sec">Been</h2>
              <ul className="divide-y divide-sep rounded-lg border border-sep">{past.map(row)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
