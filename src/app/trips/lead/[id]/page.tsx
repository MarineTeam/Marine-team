import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TripRegister } from "@/components/trip-register";
import { getCurrentUser } from "@/lib/current-user";
import { tripAccess, tripPack } from "@/lib/trips-query";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Trip register" };

/**
 * The register a leader takes on the trip: headcounts, and each child's
 * medical details and who to ring. Only for those who run trips and the
 * trip's leaders while their clearances hold.
 */
export default async function TripRegisterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=/trips/lead/${id}`);
  const access = await tripAccess(user, id);
  if (!access) notFound();
  if (access === "uncleared") {
    return (
      <div className="mx-auto max-w-xl space-y-3 px-4 py-16 text-center">
        <p className="font-medium text-ink">Your safeguarding check doesn&apos;t cover this trip yet.</p>
        <p className="text-sm text-sec">Until it does, you can&apos;t see the children&apos;s details or take the register. The trips page says what&apos;s needed.</p>
        <Link href="/trips" className="text-sm text-accent hover:underline">
          Trips away
        </Link>
      </div>
    );
  }
  const pack = await tripPack(id);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <Link href={access === "manage" ? `/admin/trips/${id}` : "/trips"} className="text-sm text-sec hover:text-ink">
          ← {access === "manage" ? "The trip" : "Trips away"}
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">{pack.trip.title}</h1>
        <p className="text-sm text-sec">
          {pack.trip.when} · {pack.children.length} {pack.children.length === 1 ? "child" : "children"} ·{" "}
          <Link href={`/trips/lead/${id}/sheet`} className="text-accent hover:underline">
            Emergency sheet to print
          </Link>
        </p>
      </div>
      <TripRegister pack={pack} />
    </div>
  );
}
