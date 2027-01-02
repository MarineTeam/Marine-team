import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { MAX_CHAPTERS, MAX_QUESTIONS } from "@/lib/sermon-drafts";
import { canMakeGuides, draftEditor } from "@/lib/sermon-drafts-guard";
import { applyDraft } from "@/lib/sermon-drafts-query";

/**
 * Each part is null when it isn't being applied. What's sent is what the
 * reviewer ended up with — edited, reordered, some ticked and some not — not
 * the draft as Claude wrote it.
 */
const schema = z.object({
  summary: z.string().max(4000).nullable(),
  chapters: z
    .array(z.object({ title: z.string().trim().min(1).max(200), seconds: z.number().int().min(0) }))
    .min(1)
    .max(MAX_CHAPTERS * 2)
    .nullable(),
  questions: z
    .array(z.object({ question: z.string().trim().min(1).max(1000), quote: z.string().trim().max(1000).nullable() }))
    .max(MAX_QUESTIONS * 2)
    .nullable(),
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ videoId: string }> }) {
  try {
    const user = await draftEditor();
    const { videoId } = await params;
    const input = schema.parse(await request.json());
    const result = await applyDraft(videoId, user.email, input, await canMakeGuides(user));
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return errorResponse(error);
  }
}
