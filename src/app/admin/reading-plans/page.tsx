import { redirect } from "next/navigation";
import { ReadingPlansManager } from "@/components/reading-plans-manager";
import { getCurrentUser } from "@/lib/current-user";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";
import { listPlansForAdmin } from "@/lib/reading-plans-query";

/**
 * Reading plans, for whoever builds them. Reachable with the plugin off — it
 * starts off — so a plan can be written before anybody is shown the page.
 */
export const dynamic = "force-dynamic";

export default async function AdminReadingPlansPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/reading-plans");
  if (!(await hasCapability(user, "manage_reading_plans"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const [pluginOn, plans] = await Promise.all([isPluginEnabled("reading-plans"), listPlansForAdmin()]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Reading plans</h1>
        <p className="mt-1 text-sm text-sec">
          Daily Bible readings people follow at <code>/plans</code>, ticking off each day and getting a nudge
          in the morning.
        </p>
        {!pluginOn && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            The <strong>Reading plans</strong> plugin is switched off, so nobody can see these yet. Write one
            first, then switch it on at <a href="/admin/plugins" className="underline">Plugins</a>.
          </p>
        )}
      </div>
      <ReadingPlansManager plans={plans} />
    </div>
  );
}
