import { notFound } from "next/navigation";
import { ConcernLeads } from "@/components/concern-leads";
import { ApiError } from "@/lib/api-guard";
import { leadsForAdmin } from "@/lib/concerns-query";
import { requirePeopleAccess } from "@/lib/households-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";

/** Naming who reads safeguarding concerns. Nothing on this page reads one. */
export default async function AdminConcernsPage() {
  await requirePeopleAccess().catch((error) => {
    if (error instanceof ApiError) notFound();
    throw error;
  });
  const [pluginOn, data] = await Promise.all([isPluginEnabled("safeguarding-concerns"), leadsForAdmin()]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Safeguarding leads</h1>
        <p className="mt-1 text-sm text-sec">
          The people who read concerns members raise — and the only people who can. Not admins, and not you from this page. Whenever
          this list changes, everybody on it before and after is told who changed it.
        </p>
      </div>
      {!pluginOn && (
        <p className="rounded-md border border-sep bg-chip px-3 py-2 text-sm text-sec">
          Raising a concern is switched off. Name the leads first, then switch it on under Plugins.
        </p>
      )}
      <ConcernLeads initial={data} />
    </div>
  );
}
