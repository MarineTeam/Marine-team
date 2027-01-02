import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MeetingView } from "@/components/meeting-view";
import { getCurrentUser } from "@/lib/current-user";
import { meetingPage } from "@/lib/meetings-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Members' meeting" };

export default async function MeetingPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isPluginEnabled("meetings"))) notFound();
  const { slug } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=${encodeURIComponent(`/meetings/${slug}`)}`);
  const page = await meetingPage(slug, user);
  if (!page) notFound();
  const { meeting } = page;

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <Link href="/meetings" className="text-sm text-sec hover:text-ink">
          ← Members&apos; meetings
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">{meeting.title}</h1>
        <p className="mt-1 text-sm text-sec">{[meeting.when, meeting.place].filter(Boolean).join(" · ")}</p>
        {!page.onRoll && (
          <p className="mt-3 rounded-md border border-sep bg-chip px-3 py-2 text-sm text-sec">
            You can see this because you run meetings. You weren&apos;t on its roll, so you can&apos;t vote.
          </p>
        )}
      </div>

      {meeting.agenda && (
        <section className="space-y-2">
          <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Agenda</h2>
          <p className="text-sm whitespace-pre-line text-ink">{meeting.agenda}</p>
        </section>
      )}

      {meeting.papers.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Papers</h2>
          <ul className="space-y-1">
            {meeting.papers.map((paper) => (
              <li key={paper.url + paper.title}>
                <a href={paper.url} className="text-sm text-accent hover:underline" rel="noopener noreferrer">
                  {paper.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <MeetingView
        slug={meeting.slug}
        started={page.started}
        maxProxies={meeting.maxProxies}
        me={page.me}
        choices={page.choices}
        motions={page.motions}
      />

      {meeting.minutes && (
        <section className="space-y-2 rounded-lg border border-sep p-4">
          <h2 className="text-sm font-semibold text-ink">Minutes</h2>
          <p className="text-sm whitespace-pre-line text-ink">{meeting.minutes}</p>
        </section>
      )}
    </div>
  );
}
