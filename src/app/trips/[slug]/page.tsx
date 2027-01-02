import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TripSignup } from "@/components/trip-signup";
import { ApiError } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/giving";
import { isPluginEnabled } from "@/lib/plugins";
import { longDate, nights } from "@/lib/trips";
import { tripPage } from "@/lib/trips-query";

export const dynamic = "force-dynamic";

const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");

async function load(slug: string) {
  if (!(await isPluginEnabled("trips"))) notFound();
  return tripPage(slug, await getCurrentUser()).catch((error) => {
    if (error instanceof ApiError) notFound();
    throw error;
  });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { trip } = await load((await params).slug);
  return { title: trip.title };
}

/** One trip: what it is, what it costs and when, and signing a child up. */
export default async function TripPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ paid?: string }> }) {
  const { slug } = await params;
  const data = await load(slug);
  const { trip } = data;
  const away = nights(trip.startsOn, trip.endsOn);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div>
        <Link href="/trips" className="text-sm text-sec hover:text-ink">
          ← Trips away
        </Link>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">{trip.title}</h1>
        <p className="mt-1 text-sm text-sec">
          {trip.when}
          {away > 0 ? ` · ${away} ${away === 1 ? "night" : "nights"} away` : " · a day out"}
          {trip.ages ? ` · ${trip.ages}` : ""}
        </p>
      </div>

      {(await searchParams).paid && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          Thank you. Your payment will show below in a moment.
        </p>
      )}

      {trip.summary && <p className="text-ink">{trip.summary}</p>}
      {trip.description && <p className="whitespace-pre-line text-sm text-ink">{trip.description}</p>}

      <dl className="grid gap-x-6 gap-y-2 rounded-lg border border-sep p-4 text-sm sm:grid-cols-2">
        {trip.venue && (
          <div>
            <dt className="text-xs text-sec">Where</dt>
            <dd className="text-ink">{trip.venue}</dd>
          </div>
        )}
        {trip.departs && (
          <div>
            <dt className="text-xs text-sec">Leaving</dt>
            <dd className="text-ink">{trip.departs}</dd>
          </div>
        )}
        {trip.returns && (
          <div>
            <dt className="text-xs text-sec">Back</dt>
            <dd className="text-ink">{trip.returns}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-sec">Cost</dt>
          <dd className="text-ink">
            {trip.price > 0 ? money(trip.price) : "Free"}
            {trip.plan.length > 1 && (
              <span className="block text-xs text-sec">
                In {trip.plan.length} payments: {trip.plan.map((row) => `${money(row.amount)} by ${longDate(row.dueOn)}`).join(", ")}
              </span>
            )}
            {trip.price > 0 && <span className="block text-xs text-sec">If the cost would stop your child coming, talk to a leader — nobody misses out for money.</span>}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-sec">Places</dt>
          <dd className="text-ink">
            {trip.placesLeft === null ? "No limit" : trip.placesLeft === 0 ? "Full — you can join the waiting list" : `${trip.placesLeft} left`}
            <span className="block text-xs text-sec">{trip.open ? `Sign up by ${longDate(trip.closesOn)}` : "Sign-up has closed"}</span>
          </dd>
        </div>
      </dl>

      <TripSignup initial={data} slug={slug} />
    </div>
  );
}
