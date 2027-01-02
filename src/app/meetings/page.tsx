import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { meetingsFor } from "@/lib/meetings-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Members' meetings" };

/**
 * The meetings a member has been given notice of: those whose roll they're
 * on. Somebody not on the membership roll sees none, and is told why.
 */
export default async function MeetingsPage() {
  if (!(await isPluginEnabled("meetings"))) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/meetings");
  const meetings = await meetingsFor(user);
  const upcoming = meetings.filter((meeting) => meeting.upcoming).reverse();
  const past = meetings.filter((meeting) => !meeting.upcoming);

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Members&apos; meetings</h1>
        <p className="mt-1 text-sm text-sec">Notices, papers, voting and minutes for members on the roll.</p>
      </div>

      {meetings.length === 0 && (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">
          No meetings here for you. Members&apos; meetings are for people on the membership roll — if you think you
          should be on it, ask the church office.
        </p>
      )}
      {upcoming.length > 0 && <MeetingList heading="Coming up" meetings={upcoming} />}
      {past.length > 0 && <MeetingList heading="Past meetings" meetings={past} />}
    </div>
  );
}

function MeetingList({ heading, meetings }: { heading: string; meetings: Awaited<ReturnType<typeof meetingsFor>> }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">{heading}</h2>
      <ul className="divide-y divide-sep rounded-lg border border-sep">
        {meetings.map((meeting) => (
          <li key={meeting.slug}>
            <Link href={`/meetings/${meeting.slug}`} className="block px-4 py-3 hover:bg-hover">
              <span className="block text-sm font-medium text-ink">{meeting.title}</span>
              <span className="block text-xs text-sec">
                {[meeting.when, meeting.place, meeting.hasMinutes ? "Minutes published" : null].filter(Boolean).join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
