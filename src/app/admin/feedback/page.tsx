import { redirect } from "next/navigation";
import { FeedbackQueue } from "@/components/feedback-queue";
import { getCurrentUser } from "@/lib/current-user";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * What people have told us: problems and ideas, and answering them.
 *
 * Behind `manage_plugins`, because whoever decides what the site does is who
 * should hear what's wrong with it. Readable with the plugin off, so turning
 * it off never loses what was already sent.
 */
export const dynamic = "force-dynamic";

export default async function AdminFeedbackPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/feedback");
  if (!(await hasCapability(user, "manage_plugins"))) {
    return <p className="text-sm text-zinc-500">You don&apos;t have access to this.</p>;
  }
  const pluginOn = await isPluginEnabled("feedback");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Tell us</h1>
        <p className="mt-1 text-sm text-sec">
          Problems and ideas from <code>/feedback</code> and from the error screen. Whoever sent one hears
          when it&apos;s fixed, done or turned down, and sees your reply — that is what makes them tell you
          the next thing.
        </p>
        {!pluginOn && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            The <strong>Tell us</strong> plugin is switched off, so nobody can send anything new. What was
            already sent is still here.
          </p>
        )}
      </div>
      <FeedbackQueue />
    </div>
  );
}
