import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { liftsMember } from "@/lib/lifts-guard";
import { ask } from "@/lib/lifts-query";

/** A rider asking a driver (`offerId`), or a driver offering a rider (`requestId`). */
const schema = z.union([z.object({ offerId: z.string().min(1) }), z.object({ requestId: z.string().min(1) })]);

export async function POST(request: NextRequest) {
  try {
    const gate = await liftsMember();
    if ("refused" in gate) return gate.refused;
    const result = await ask(gate.user, schema.parse(await request.json()));
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
