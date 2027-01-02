import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { meetingMember } from "@/lib/meetings-guard";
import { sendApologies } from "@/lib/meetings-query";

/** Sending apologies for a members' meeting, and taking them back. Before it starts only. */
type Context = { params: Promise<{ slug: string }> };

export async function POST(_request: NextRequest, context: Context) {
  try {
    const who = await meetingMember();
    if ("refused" in who) return who.refused;
    await sendApologies((await context.params).slug, who.user, true);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const who = await meetingMember();
    if ("refused" in who) return who.refused;
    await sendApologies((await context.params).slug, who.user, false);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
