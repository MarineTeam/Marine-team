import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { liftsMember } from "@/lib/lifts-guard";
import { act } from "@/lib/lifts-query";

const schema = z.object({ action: z.enum(["agree", "decline", "withdraw", "end"]) });

/** Says yes or no, takes back an ask, or stops a lift. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await liftsMember();
    if ("refused" in gate) return gate.refused;
    const { id } = await params;
    const { action } = schema.parse(await request.json());
    await act(gate.user, id, action);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
