import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { LEAD_ENTRY_KINDS } from "@/lib/concerns";
import { concernUser } from "@/lib/concerns-guard";
import { addEntry, concernForLead } from "@/lib/concerns-query";

const schema = z.object({
  kind: z.enum(LEAD_ENTRY_KINDS),
  body: z.string().trim().min(1, "Write something.").max(20000),
  referredTo: z.string().trim().max(200).nullish().transform((value) => value || null),
});

/** Adds a line to a concern's record. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await concernUser();
    const { id } = await context.params;
    await addEntry(id, user, schema.parse(await request.json()));
    return NextResponse.json(await concernForLead(id, user, { opened: false }), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
