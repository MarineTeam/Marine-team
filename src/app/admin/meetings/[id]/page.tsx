import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MeetingEditor } from "@/components/meeting-editor";
import { getCurrentUser } from "@/lib/current-user";
import { meetingForAdmin } from "@/lib/meetings-query";
import { hasCapability } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function AdminMeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=/admin/meetings/${id}`);
  if (!(await hasCapability(user, "run_meetings"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const data = await meetingForAdmin(id);
  if (!data) notFound();

  return (
    <div className="space-y-4">
      <Link href="/admin/meetings" className="text-sm text-sec hover:text-ink">
        ← Members&apos; meetings
      </Link>
      <MeetingEditor data={data} />
    </div>
  );
}
