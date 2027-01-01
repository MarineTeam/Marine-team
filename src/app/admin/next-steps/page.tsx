import { redirect } from "next/navigation";
import { NextStepsManager } from "@/components/next-steps-manager";
import { getCurrentUser } from "@/lib/current-user";
import { addIsoDays, todayIso } from "@/lib/dates";
import { nextStepsForAdmin, refresh } from "@/lib/next-steps-query";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * Next steps for newcomers: the path, everybody on it, and how far people
 * get. Reachable with the plugin off, so a path can be agreed and written
 * before the app starts raising follow-ups from it.
 */
export const dynamic = "force-dynamic";

const SPANS = { "3": 91, "6": 182, "12": 365 } as const;

export default async function AdminNextStepsPage({ searchParams }: { searchParams: Promise<{ months?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/next-steps");
  if (!(await hasCapability(user, "manage_people"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const { months } = await searchParams;
  const span = months && months in SPANS ? (months as keyof typeof SPANS) : months === "all" ? "all" : "12";
  const since = span === "all" ? null : addIsoDays(todayIso(), -SPANS[span]);
  const pluginOn = await isPluginEnabled("next-steps");
  // Tick what the records already show before drawing anybody's progress.
  if (pluginOn) await refresh();
  const [data, followUpsOn] = await Promise.all([nextStepsForAdmin(since), isPluginEnabled("follow-ups")]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Next steps</h1>
        <p className="mt-1 text-sm text-sec">
          The path the church walks newcomers along. Most steps tick themselves from what the app already knows;
          somebody who sits on a step too long gets a follow-up.
        </p>
        {!pluginOn && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            The <strong>Next steps for newcomers</strong> plugin is switched off, so nothing ticks itself and no
            follow-ups are raised. Switch it on at <a href="/admin/plugins" className="underline">Plugins</a>.
          </p>
        )}
        {pluginOn && !followUpsOn && (
          <p className="mt-2 text-sm text-sec">
            Follow-ups are switched off, so a stall shows here but raises no card.
          </p>
        )}
      </div>
      <NextStepsManager data={data} span={span} />
    </div>
  );
}
