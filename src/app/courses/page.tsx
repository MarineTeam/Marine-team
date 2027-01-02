import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { STATUS_LABELS } from "@/lib/courses";
import { listCourses } from "@/lib/courses-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Courses" };

/**
 * Courses open for sign-up, and any you're on. Open to visitors: the people a
 * course like Alpha most wants are the ones who haven't signed in yet.
 */
export default async function CoursesPage() {
  if (!(await isPluginEnabled("courses"))) notFound();
  const user = await getCurrentUser();
  const courses = await listCourses(user);

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Courses</h1>
        <p className="mt-1 text-sm text-sec">A few weeks, the same people, one subject.</p>
      </div>

      {courses.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">
          No courses open just now.
        </p>
      ) : (
        <ul className="divide-y divide-sep rounded-lg border border-sep">
          {courses.map((course) => (
            <li key={course.slug}>
              <Link href={`/courses/${course.slug}`} className="block px-4 py-3 hover:bg-hover">
                <span className="block text-sm font-medium text-ink">
                  {course.title}
                  {course.enrolled && <span className="ml-2 text-xs font-normal text-accent">You&apos;re on this</span>}
                </span>
                <span className="block text-xs text-sec">
                  {[
                    course.status === "OPEN" ? null : STATUS_LABELS[course.status],
                    course.when,
                    `${course.sessions} ${course.sessions === 1 ? "session" : "sessions"}`,
                    course.status === "OPEN" && course.placesLeft !== null
                      ? course.placesLeft === 0
                        ? "Full"
                        : `${course.placesLeft} ${course.placesLeft === 1 ? "place" : "places"} left`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {course.summary && <span className="mt-1 line-clamp-2 block text-sm text-sec">{course.summary}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
