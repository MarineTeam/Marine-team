import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { MAX_CANDIDATES } from "@/lib/meetings";
import { meetingMember } from "@/lib/meetings-guard";
import { castVote } from "@/lib/meetings-query";

/**
 * Casting a vote: your own, or one for a member whose proxy you hold. The
 * answer says only that it was counted — never a running total, which while
 * people are voting would give each of them away.
 */
type Context = { params: Promise<{ slug: string; motionId: string }> };

const schema = z.object({
  answers: z.array(z.string().max(80)).max(MAX_CANDIDATES),
  forPersonId: z.string().min(1).max(40).nullish(),
});

export async function POST(request: NextRequest, context: Context) {
  try {
    const who = await meetingMember();
    if ("refused" in who) return who.refused;
    const { slug, motionId } = await context.params;
    const { answers, forPersonId } = schema.parse(await request.json());
    await castVote(slug, motionId, who.user, answers, forPersonId ?? null);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
