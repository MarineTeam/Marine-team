import { redirect } from "next/navigation";
import { CoursesManager } from "@/components/courses-manager";
import { getCurrentUser } from "@/lib/current-user";
import { listForAdmin } from "@/lib/courses-query";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";

/** Courses, for whoever runs them. Reachable with the plugin off, so a course can be ready before it's announced. */
export const dynamic = "force-dynamic";

export default async function AdminCoursesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/courses");
  if (!(await hasCapability(user, "run_courses"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const [pluginOn, courses] = await Promise.all([isPluginEnabled("courses"), listForAdmin()]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Courses</h1>
        <p className="text-sm text-sec">Set one up, open it for sign-up, take the register each week, and mark who finished.</p>
      </div>
      {!pluginOn && (
        <p className="rounded-md border border-sep bg-chip px-3 py-2 text-sm text-sec">
          Courses are switched off, so members can&apos;t see them yet. Switch them on under Plugins.
        </p>
      )}
      <CoursesManager courses={courses} />
    </div>
  );
}
