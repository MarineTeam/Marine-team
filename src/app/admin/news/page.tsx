import { redirect } from "next/navigation";
import { NewsManager } from "@/components/news-manager";
import { getCurrentUser } from "@/lib/current-user";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * The news, for whoever writes it.
 *
 * Reachable whether or not the plugin is on — it starts off — so the first few
 * posts can be written and scheduled before the section is switched on and
 * anybody is shown an empty page.
 */
export const dynamic = "force-dynamic";

export default async function AdminNewsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/news");
  if (!(await hasCapability(user, "manage_news"))) {
    return <p className="text-sm text-zinc-500">You don&apos;t have access to this.</p>;
  }
  const pluginOn = await isPluginEnabled("news");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">News</h1>
        <p className="mt-1 text-sm text-sec">
          Posts people read at <code>/news</code>, newest first. Pin one to keep it at the top,
          schedule one to go up later, or keep one to members.
        </p>
        {!pluginOn && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            The <strong>News</strong> plugin is switched off, so nobody can see these yet. Write a few
            first, then switch it on at <a href="/admin/plugins" className="underline">Plugins</a>.
          </p>
        )}
      </div>
      <NewsManager />
    </div>
  );
}
