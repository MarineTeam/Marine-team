import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { paySchema, tripsMember } from "@/lib/trips-guard";
import { startTripCheckout } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string }> };

/** Opens a checkout for a payment towards a place. */
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const user = await tripsMember();
    const { amount } = paySchema.parse(await request.json());
    return NextResponse.json({ url: await startTripCheckout((await params).id, user, amount) });
  } catch (error) {
    return errorResponse(error);
  }
}
