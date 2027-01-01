import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { meetingMember } from "@/lib/meetings-guard";
import { memberProxy } from "@/lib/meetings-query";

/** Asking another member to vote for you, changing who, or taking it back. */
type Context = { params: Promise<{ slug: string }> };

const schema = z.object({ holderId: z.string().min(1).max(40) });

export async function PUT(request: NextRequest, context: Context) {
  try {
    const who = await meetingMember();
    if ("refused" in who) return who.refused;
    const { holderId } = schema.parse(await request.json());
    await memberProxy((await context.params).slug, who.user, holderId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const who = await meetingMember();
    if ("refused" in who) return who.refused;
    await memberProxy((await context.params).slug, who.user, null);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
