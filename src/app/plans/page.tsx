import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";
import { progressLine } from "@/lib/reading-plans";
import { publishedPlans } from "@/lib/reading-plans-query";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reading plans" };

/**
 * The plans on offer, and — for somebody reading any — today's reading from
 * each at the top, since that is what they opened the page for.
 */
export default async function PlansPage() {
  if (!(await isPluginEnabled("reading-plans"))) notFound();
  const user = await getCurrentUser();
  const plans = await publishedPlans(user?.id ?? null);
  const mine = plans.filter((plan) => plan.reading);
  const others = plans.filter((plan) => !plan.reading);

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Reading plans</h1>
        <p className="mt-1 text-sm text-sec">
          A little of the Bible each day. Read at your own pace — tick off what you&apos;ve read, in any order.
        </p>
      </div>

      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">You&apos;re reading</h2>
          <ul className="divide-y divide-sep rounded-lg border border-sep">
            {mine.map((plan) => {
              const reading = plan.reading!;
              return (
                <li key={plan.slug}>
                  <Link href={`/plans/${plan.slug}`} className="block px-4 py-3 hover:bg-hover">
                    <span className="block text-sm font-medium text-ink">{plan.title}</span>
                    {reading.today && (
                      <span className="mt-0.5 block text-sm text-ink">
                        {reading.readToday ? "✓ " : "Today: "}
                        {reading.today}
                      </span>
                    )}
                    <span className="mt-0.5 block text-xs text-sec">
                      {progressLine(reading.progress, reading.day, plan.length)}
                    </span>
                    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-chip" aria-hidden>
                      <span className="block h-full bg-accent" style={{ width: `${reading.progress.percent}%` }} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {others.length > 0 ? (
        <section className="space-y-2">
          {mine.length > 0 && (
            <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">More plans</h2>
          )}
          <ul className="divide-y divide-sep rounded-lg border border-sep">
            {others.map((plan) => (
              <li key={plan.slug}>
                <Link href={`/plans/${plan.slug}`} className="block px-4 py-3 hover:bg-hover">
                  <span className="block text-sm font-medium text-ink">{plan.title}</span>
                  <span className="block text-xs text-sec">
                    {plan.length} {plan.length === 1 ? "day" : "days"}
                    {plan.startsOn && ` · read together from ${new Date(`${plan.startsOn}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`}
                  </span>
                  {plan.description && (
                    <span className="mt-1 line-clamp-2 block text-sm text-sec">{plan.description}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        mine.length === 0 && (
          <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">
            There aren&apos;t any reading plans yet.
          </p>
        )
      )}
    </div>
  );
}
