import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { concernUser } from "@/lib/concerns-guard";
import { addMore } from "@/lib/concerns-query";

const schema = z.object({ body: z.string().trim().min(1, "Write what you want to add.").max(20000) });

/** The person who raised a concern adds to it. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await concernUser();
    const { id } = await context.params;
    await addMore(id, user, schema.parse(await request.json()).body);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
