import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { tripLeader } from "@/lib/trips-guard";
import { tripPack } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string }> };

/**
 * What a leader takes on the trip. Not cached by anything in between: it has
 * children's medical details in it.
 */
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await tripLeader(id);
    return NextResponse.json(await tripPack(id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
