"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STATUS_LABELS, type CourseStatus } from "@/lib/courses";

type Row = {
  id: string;
  title: string;
  status: CourseStatus;
  when: string;
  sessions: number;
  enrolled: number;
  finished: number;
  capacity: number | null;
};

/** The list of courses, and starting a new one. */
export function CoursesManager({ courses }: { courses: Row[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const response = await fetch("/api/admin/courses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(body.error ?? "Couldn't start that course.");
      setBusy(false);
      return;
    }
    router.push(`/admin/courses/${body.id}`);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={create} className="flex flex-wrap items-end gap-2 rounded-lg border border-sep p-4">
        <label className="block min-w-64 flex-1 text-sm">
          <span className="text-sec">New course</span>
          <input
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Alpha, spring term"
            className="mt-1 w-full rounded-md border border-sep px-3 py-2 text-sm"
          />
        </label>
        <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-2 text-sm text-white disabled:opacity-60">
          Start it
        </button>
        {error && <p className="w-full text-sm text-red-600">{error}</p>}
      </form>

      {courses.length === 0 ? (
        <p className="text-sm text-sec">No courses yet.</p>
      ) : (
        <ul className="divide-y divide-sep rounded-lg border border-sep">
          {courses.map((course) => (
            <li key={course.id}>
              <Link href={`/admin/courses/${course.id}`} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 hover:bg-hover">
                <span>
                  <span className="block text-sm font-medium text-ink">{course.title}</span>
                  <span className="block text-xs text-sec">
                    {[STATUS_LABELS[course.status], course.when, `${course.sessions} sessions`].join(" · ")}
                  </span>
                </span>
                <span className="text-xs text-sec">
                  {course.enrolled}
                  {course.capacity !== null ? ` of ${course.capacity}` : ""} signed up
                  {course.finished > 0 ? ` · ${course.finished} finished` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
