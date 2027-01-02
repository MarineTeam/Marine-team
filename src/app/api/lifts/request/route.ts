import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { liftsMember, requestSchema } from "@/lib/lifts-guard";
import { removeMine, saveRequest } from "@/lib/lifts-query";

/** Asks for lifts, or changes the request. */
export async function PUT(request: NextRequest) {
  try {
    const gate = await liftsMember();
    if ("refused" in gate) return gate.refused;
    await saveRequest(gate.user, requestSchema.parse(await request.json()));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Stops it altogether, telling whoever it was agreed or pending with. */
export async function DELETE() {
  try {
    const gate = await liftsMember();
    if ("refused" in gate) return gate.refused;
    await removeMine(gate.user, "request");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
