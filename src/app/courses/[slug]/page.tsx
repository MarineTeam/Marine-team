import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourseEnrol } from "@/components/course-enrol";
import { ApiError } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { STATUS_LABELS } from "@/lib/courses";
import { runsCourses } from "@/lib/courses-guard";
import { coursePage } from "@/lib/courses-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Course" };

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isPluginEnabled("courses"))) notFound();
  const { slug } = await params;
  const user = await getCurrentUser();
  const course = await coursePage(slug, user, await runsCourses(user)).catch((error) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <Link href="/courses" className="text-sm text-sec hover:text-ink">
          ← Courses
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">{course.title}</h1>
        {course.summary && <p className="mt-1 text-sec">{course.summary}</p>}
        <p className="mt-2 text-sm text-sec">
          {[
            course.status === "OPEN" ? null : STATUS_LABELS[course.status],
            course.leaders ? `Led by ${course.leaders}` : null,
            course.location,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      <CourseEnrol
        slug={course.slug}
        signedIn={Boolean(user)}
        enrolled={course.enrolled}
        finished={course.finished}
        canEnrol={course.canEnrol}
        whyNot={course.whyNot}
        placesLeft={course.placesLeft}
        progress={course.progress}
      />

      {course.description && <div className="text-sm whitespace-pre-line text-ink">{course.description}</div>}

      <section className="space-y-2">
        <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Sessions</h2>
        <ol className="divide-y divide-sep rounded-lg border border-sep">
          {course.sessions.map((session, index) => (
            <li key={session.id} className={`px-4 py-3 ${session.past ? "opacity-70" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-ink">
                  {index + 1}. {session.title}
                </span>
                {session.you && (
                  <span className={`text-xs ${session.you === "present" ? "text-accent" : "text-ter"}`}>
                    {session.you === "present" ? "You were there" : "Missed"}
                  </span>
                )}
              </div>
              <p className="text-xs text-sec">
                {session.when}
                {session.location ? ` · ${session.location}` : ""}
              </p>
              {session.materials && (
                <div className="mt-2 rounded-md bg-chip px-3 py-2 text-sm whitespace-pre-line text-ink">{session.materials}</div>
              )}
            </li>
          ))}
        </ol>
        {course.materialsHidden && (
          <p className="text-xs text-ter">Handouts and readings for each session are shown to the people on the course.</p>
        )}
      </section>
    </div>
  );
}
