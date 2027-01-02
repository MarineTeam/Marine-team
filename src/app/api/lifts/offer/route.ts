import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { liftsMember, offerSchema } from "@/lib/lifts-guard";
import { removeMine, saveOffer } from "@/lib/lifts-query";

/** Offers lifts, or changes the offer. */
export async function PUT(request: NextRequest) {
  try {
    const gate = await liftsMember();
    if ("refused" in gate) return gate.refused;
    await saveOffer(gate.user, offerSchema.parse(await request.json()));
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
    await removeMine(gate.user, "offer");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
