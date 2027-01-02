import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CourseAdmin } from "@/components/course-admin";
import { ApiError } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { keepsRoll } from "@/lib/courses-guard";
import { courseForAdmin } from "@/lib/courses-query";
import { hasCapability } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function AdminCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  if (!user) redirect(`/auth/login?returnTo=${encodeURIComponent(`/admin/courses/${id}`)}`);
  if (!(await hasCapability(user, "run_courses"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const course = await courseForAdmin(id, await keepsRoll(user)).catch((error) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });

  return (
    <div className="space-y-4">
      <Link href="/admin/courses" className="text-sm text-accent hover:underline">
        ← Courses
      </Link>
      <CourseAdmin initial={course} />
    </div>
  );
}
