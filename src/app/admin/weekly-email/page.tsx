import { redirect } from "next/navigation";
import { WeeklyEmailManager } from "@/components/weekly-email-manager";
import { getCurrentUser } from "@/lib/current-user";
import { hasCapability } from "@/lib/permissions";

/**
 * "This week at …": the day it goes, a line at the top, and this week's as it
 * would arrive. Behind the same grant as announcements.
 */
export const dynamic = "force-dynamic";

export default async function AdminWeeklyEmailPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/weekly-email");
  if (!(await hasCapability(user, "manage_users"))) {
    return <p className="text-sm text-zinc-500">You don&apos;t have access to this.</p>;
  }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Weekly email</h1>
        <p className="mt-1 text-sm text-sec">
          The week&apos;s news, what&apos;s coming up and new sermons, with each member&apos;s own rota at the top
          of theirs — put together and sent by itself on the day you choose. A week with nothing in it sends
          nothing.
        </p>
      </div>
      <WeeklyEmailManager />
    </div>
  );
}
