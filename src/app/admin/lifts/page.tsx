import { LiftsAdmin } from "@/components/lifts-admin";
import { requireSafeguarding } from "@/lib/clearance-query";
import { liftsForAdmin } from "@/lib/lifts-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";

/**
 * The areas people travel from, the clearance a driver needs to carry a child
 * or an adult who needs care, and how lifts are going. Open while the plugin
 * is off, so the areas and the rule can be settled before members see it.
 */
export default async function AdminLiftsPage() {
  await requireSafeguarding();
  const [enabled, safeguarding, data] = await Promise.all([
    isPluginEnabled("lifts"),
    isPluginEnabled("safeguarding"),
    liftsForAdmin(),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Lifts to church</h1>
        <p className="mt-1 text-sm text-sec">
          Members offer seats or ask for a lift from one of these areas, and find each other. Where somebody is picked up
          and how to reach them is shown only to the person they&apos;ve agreed a lift with — not here.
        </p>
      </div>
      {!enabled && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          Lifts is switched off, so members can&apos;t see it yet. Set up the areas first, then switch it on under Plugins.
        </p>
      )}
      {!safeguarding && data.requires.length > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          Safeguarding is switched off, so nobody&apos;s clearance can be recorded — and until one is, no lift with a child
          or an adult who needs care can be agreed.
        </p>
      )}
      <LiftsAdmin initial={JSON.parse(JSON.stringify(data))} />
    </div>
  );
}
