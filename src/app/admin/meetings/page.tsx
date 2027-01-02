import { redirect } from "next/navigation";
import { MeetingsManager } from "@/components/meetings-manager";
import { getCurrentUser } from "@/lib/current-user";
import { listMeetingsForAdmin } from "@/lib/meetings-query";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * Members' meetings, for the secretary. Reachable with the plugin off so a
 * meeting can be prepared; the notice can't go until it's on.
 */
export const dynamic = "force-dynamic";

export default async function AdminMeetingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/meetings");
  if (!(await hasCapability(user, "run_meetings"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const [pluginOn, meetings] = await Promise.all([isPluginEnabled("meetings"), listMeetingsForAdmin()]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Members&apos; meetings</h1>
        <p className="mt-1 text-sm text-sec">
          Call a meeting of the members on the roll, keep the register, take votes and publish the minutes.
        </p>
        {!pluginOn && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            The <strong>Members&apos; meetings</strong> plugin is switched off. You can prepare a meeting, but the
            notice can&apos;t go until it&apos;s on at <a href="/admin/plugins" className="underline">Plugins</a>.
          </p>
        )}
      </div>
      <MeetingsManager meetings={meetings} />
    </div>
  );
}
