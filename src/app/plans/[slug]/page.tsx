import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReadingPlanView } from "@/components/reading-plan-view";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";
import { planPage } from "@/lib/reading-plans-query";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await props.params;
  const plan = await planPage(slug, null, false);
  return { title: plan?.title ?? "Reading plan", description: plan?.description?.slice(0, 200) ?? undefined };
}

/**
 * One plan: what it is, every day of it, and — for somebody reading it —
 * where they are. Readable without an account, because a plan is worth
 * looking through before deciding; following it needs one, for the ticks and
 * the reminders to belong to somebody.
 */
export default async function PlanPage(props: { params: Promise<{ slug: string }> }) {
  if (!(await isPluginEnabled("reading-plans"))) notFound();
  const { slug } = await props.params;
  const user = await getCurrentUser();
  const plan = await planPage(slug, user?.id ?? null, Boolean(user));
  if (!plan) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <p className="text-sm">
        <Link href="/plans" className="text-accent hover:underline">
          ← Reading plans
        </Link>
      </p>
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">{plan.title}</h1>
        {plan.series && (
          <p className="mt-1 text-sm text-sec">
            Reads alongside the series{" "}
            <Link href={`/series/${plan.series.slug}`} className="text-accent hover:underline">
              {plan.series.title}
            </Link>
          </p>
        )}
      </div>
      {plan.description && <div className="text-sm whitespace-pre-wrap text-ink">{plan.description}</div>}
      <ReadingPlanView plan={plan} signedIn={Boolean(user)} />
    </div>
  );
}
