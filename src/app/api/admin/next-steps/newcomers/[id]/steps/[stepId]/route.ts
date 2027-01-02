import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { pathKeeper } from "@/lib/next-steps-guard";
import { setTick } from "@/lib/next-steps-query";

/** Ticking a step by hand, or taking a tick away — the one thing the app never does by itself. */
const schema = z.object({ ticked: z.boolean() });

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string; stepId: string }> }) {
  try {
    const user = await pathKeeper();
    const { id, stepId } = await context.params;
    const { ticked } = schema.parse(await request.json());
    await setTick(id, stepId, ticked, user.email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
