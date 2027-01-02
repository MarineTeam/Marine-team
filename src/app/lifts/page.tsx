import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LiftsBoard } from "@/components/lifts-board";
import { getCurrentUser } from "@/lib/current-user";
import { liftsPage } from "@/lib/lifts-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Lifts to church" };

/**
 * Offering a seat and asking for one. Members only: it says who needs help
 * getting anywhere, and, once a lift is agreed, where they live.
 */
export default async function LiftsPage() {
  if (!(await isPluginEnabled("lifts"))) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/lifts");
  const data = await liftsPage(user);

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Lifts to church</h1>
        <p className="mt-1 text-sm text-sec">
          Offer a seat, or ask for one. Where you&apos;re picked up and how to reach you are shown only to the person you
          agree a lift with, once you&apos;ve both said yes.
        </p>
      </div>
      {data.areas.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">
          The church hasn&apos;t set up the areas people travel from yet.
        </p>
      ) : (
        <LiftsBoard data={JSON.parse(JSON.stringify(data))} />
      )}
    </div>
  );
}
