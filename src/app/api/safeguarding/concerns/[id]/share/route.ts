import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { concernUser } from "@/lib/concerns-guard";
import { concernForLead, shareWith } from "@/lib/concerns-query";

const schema = z.object({ userId: z.string().min(1) });

/** Passes a concern to another lead. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await concernUser();
    const { id } = await context.params;
    await shareWith(id, user, schema.parse(await request.json()).userId);
    return NextResponse.json(await concernForLead(id, user, { opened: false }));
  } catch (error) {
    return errorResponse(error);
  }
}
