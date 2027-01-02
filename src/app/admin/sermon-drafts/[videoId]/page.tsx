import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SermonDraftReview } from "@/components/sermon-draft-review";
import { getCurrentUser } from "@/lib/current-user";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";
import { sermonDraftConfig } from "@/lib/sermon-drafts-api";
import { draftForReview } from "@/lib/sermon-drafts-query";

/** One video's draft: check it, edit it, and apply the parts worth keeping. */
export const dynamic = "force-dynamic";

export default async function SermonDraftPage({ params }: { params: Promise<{ videoId: string }> }) {
  const { videoId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=/admin/sermon-drafts/${videoId}`);
  if (!(await hasCapability(user, "manage_videos"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const [review, pluginOn, canMakeGuides] = await Promise.all([
    draftForReview(videoId),
    isPluginEnabled("sermon-drafts"),
    hasCapability(user, "manage_events"),
  ]);
  if (!review) notFound();
  const canDraft = pluginOn && sermonDraftConfig() !== null && !review.video.problem;
  const draft = review.draft;

  return (
    <div className="space-y-4">
      <div>
        <Link href="/admin/sermon-drafts" className="text-sm text-sec hover:text-ink">
          ← Sermon drafts
        </Link>
        <h1 className="mt-1 text-lg font-semibold text-ink">{review.video.title}</h1>
        <p className="text-sm text-sec">
          {[review.video.speaker, review.video.durationSeconds ? `${Math.round(review.video.durationSeconds / 60)} minutes` : null]
            .filter(Boolean)
            .join(" · ")}
          {" · "}
          <Link href={`/videos/${review.video.slug}`} className="text-accent hover:underline">
            Open the video
          </Link>
        </p>
      </div>
      {/* Keyed on the draft, so a newly finished one starts the form afresh — but not on applying it, which keeps what was typed. */}
      <SermonDraftReview
        key={`${draft?.status ?? "none"}:${draft?.finishedAt ?? ""}`}
        review={review}
        canDraft={canDraft}
        canMakeGuides={canMakeGuides}
      />
    </div>
  );
}
