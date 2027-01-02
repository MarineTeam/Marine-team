import { redirect } from "next/navigation";
import { SignupSheetsManager } from "@/components/signup-sheets-manager";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/db";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";
import { listSheetsForAdmin } from "@/lib/signups-query";

/**
 * Sign-up sheets and meal trains, for whoever runs them. Reachable with the
 * plugin off so a sheet can be ready before anybody is shown the page.
 *
 * `?household=…&followUp=…` starts a meal train from a follow-up, which is
 * where the need usually turns up.
 */
export const dynamic = "force-dynamic";

export default async function AdminSignupsPage({
  searchParams,
}: {
  searchParams: Promise<{ household?: string; followUp?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/signups");
  if (!(await hasCapability(user, "manage_signups"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const { household: householdId, followUp: followUpId } = await searchParams;
  const [pluginOn, sheets, household] = await Promise.all([
    isPluginEnabled("signups"),
    listSheetsForAdmin(),
    householdId
      ? prisma.household.findUnique({ where: { id: householdId }, select: { id: true, name: true } })
      : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Sign-up sheets</h1>
        <p className="mt-1 text-sm text-sec">
          Slots people put their names against at <code>/signups</code>, and meal trains for a family going
          through something.
        </p>
        {!pluginOn && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            The <strong>Sign-up sheets</strong> plugin is switched off, so nobody can see these yet. Switch it on
            at <a href="/admin/plugins" className="underline">Plugins</a>.
          </p>
        )}
      </div>
      <SignupSheetsManager
        sheets={sheets}
        start={household ? { householdId: household.id, householdName: household.name, followUpId: followUpId ?? null } : null}
      />
    </div>
  );
}
