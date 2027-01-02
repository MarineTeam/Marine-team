import { after, NextRequest, NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/lib/api-guard";
import { isPluginEnabled } from "@/lib/plugins";
import { sermonDraftConfig } from "@/lib/sermon-drafts-api";
import { draftEditor } from "@/lib/sermon-drafts-guard";
import { discardDraft, draftForReview, queueDraft, runDraft } from "@/lib/sermon-drafts-query";

type Context = { params: Promise<{ videoId: string }> };

/**
 * Long enough for one draft: the work happens after the response, inside
 * this function's lifetime. On hosting with a shorter ceiling the run is cut
 * off, and the nightly job picks it up again (up to three attempts).
 */
export const maxDuration = 300;

/** Where this video's draft has got to, for the review page to poll. */
export async function GET(_request: NextRequest, { params }: Context) {
  try {
    await draftEditor();
    const { videoId } = await params;
    const review = await draftForReview(videoId);
    if (!review) throw new ApiError(404, "not_found", "That video isn't here.");
    return NextResponse.json(review);
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Asks for a draft, replacing the last one, and starts writing it once the
 * response has gone: the admin sees "drafting" straight away rather than
 * waiting a minute for an answer.
 */
export async function POST(_request: NextRequest, { params }: Context) {
  try {
    const user = await draftEditor();
    const { videoId } = await params;
    if (!(await isPluginEnabled("sermon-drafts"))) {
      throw new ApiError(409, "plugin_off", "Sermon drafts are switched off. Turn the plugin on first.");
    }
    const config = sermonDraftConfig();
    if (!config) throw new ApiError(409, "no_key", "No Claude API key is configured (ANTHROPIC_API_KEY).");
    const draft = await queueDraft(videoId, user.email);
    after(async () => {
      try {
        await runDraft(draft.id, config);
      } catch (error) {
        console.error("sermon draft run failed", draft.id, error);
      }
    });
    return NextResponse.json({ ok: true, status: "QUEUED" }, { status: 202 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Throws the draft away. Whatever was applied from it stays. */
export async function DELETE(_request: NextRequest, { params }: Context) {
  try {
    const user = await draftEditor();
    const { videoId } = await params;
    await discardDraft(videoId, user.email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
