import Link from "next/link";
import { redirect } from "next/navigation";
import { SermonDraftButton } from "@/components/sermon-draft-button";
import { getCurrentUser } from "@/lib/current-user";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";
import { TRANSCRIPT_PROBLEMS } from "@/lib/sermon-drafts";
import { sermonDraftConfig } from "@/lib/sermon-drafts-api";
import { listForAdmin } from "@/lib/sermon-drafts-query";

/**
 * Every video with a transcript, and where its draft has got to. Drafting
 * happens here and on each video's review page; nothing here changes what
 * members see.
 */
export const dynamic = "force-dynamic";

const dateLabel = (date: Date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default async function SermonDraftsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/sermon-drafts");
  if (!(await hasCapability(user, "manage_videos"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const [videos, pluginOn] = await Promise.all([listForAdmin(), isPluginEnabled("sermon-drafts")]);
  const configured = sermonDraftConfig() !== null;
  const canDraft = pluginOn && configured;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Sermon drafts</h1>
        <p className="mt-1 text-sm text-sec">
          A summary, chapters and small-group questions drafted from a sermon&apos;s transcript by Claude, for you to
          check. Quotes are checked against the transcript, and nothing reaches members until you apply it.
        </p>
        {!pluginOn && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            The <strong>Sermon drafts</strong> plugin is switched off. Switch it on at{" "}
            <a href="/admin/plugins" className="underline">Plugins</a> to draft.
          </p>
        )}
        {pluginOn && !configured && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            No Claude API key is configured. Whoever looks after the site sets <code>ANTHROPIC_API_KEY</code>.
          </p>
        )}
        <p className="mt-2 text-xs text-ter">
          What is sent: each sermon&apos;s title, preacher, readings and transcript — nothing about anybody in the
          congregation.
        </p>
      </div>

      <section className="rounded-lg border border-sep">
        {videos.length === 0 ? (
          <p className="p-4 text-sm text-sec">
            No videos have a transcript yet. Add one on the video, or ask for one to be transcribed.
          </p>
        ) : (
          <ul className="divide-y divide-sep">
            {videos.map((video) => {
              const draft = video.sermonDraft;
              return (
                <li key={video.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <Link href={`/admin/sermon-drafts/${video.id}`} className="text-sm font-medium text-ink hover:underline">
                      {video.title}
                    </Link>
                    <p className="text-xs text-sec">
                      {[video.speaker, dateLabel(video.createdAt), `${video.words.toLocaleString("en-GB")} words`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {video.problem && <p className="text-xs text-ter">{TRANSCRIPT_PROBLEMS[video.problem]}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <DraftState draft={draft} />
                    {draft?.status === "READY" ? (
                      <Link href={`/admin/sermon-drafts/${video.id}`} className="text-sm text-accent hover:underline">
                        Review
                      </Link>
                    ) : (
                      canDraft &&
                      !video.problem &&
                      draft?.status !== "QUEUED" &&
                      draft?.status !== "RUNNING" && (
                        <SermonDraftButton videoId={video.id} label={draft ? "Draft again" : "Draft"} />
                      )
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function DraftState({
  draft,
}: {
  draft: { status: string; error: string | null; appliedAt: Date | null } | null;
}) {
  if (!draft) return null;
  if (draft.status === "QUEUED" || draft.status === "RUNNING") return <span className="text-xs text-sec">Drafting…</span>;
  if (draft.status === "FAILED") {
    return (
      <span className="text-xs text-red-600" title={draft.error ?? undefined}>
        Didn&apos;t work
      </span>
    );
  }
  if (draft.appliedAt) return <span className="text-xs text-sec">Applied {dateLabel(draft.appliedAt)}</span>;
  return <span className="rounded-md bg-chip px-2 py-0.5 text-xs text-ink">Ready to review</span>;
}
