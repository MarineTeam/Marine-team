import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { concernUser } from "@/lib/concerns-guard";
import { concernForLead, keepLonger } from "@/lib/concerns-query";
import { isIsoDate } from "@/lib/dates";

const schema = z.object({ keepUntil: z.string().refine(isIsoDate, "Not a date") });

/** Keeps a closed concern longer, after review. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await concernUser();
    const { id } = await context.params;
    await keepLonger(id, user, schema.parse(await request.json()).keepUntil);
    return NextResponse.json(await concernForLead(id, user, { opened: false }));
  } catch (error) {
    return errorResponse(error);
  }
}
