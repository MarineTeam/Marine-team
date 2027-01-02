import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { refundSchema, tripsAdmin } from "@/lib/trips-guard";
import { deleteTripPayment, refundTripPayment, tripDetail } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string; paymentId: string }> };

/** How much of a payment has gone back. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await tripsAdmin();
    const { id, paymentId } = await params;
    await refundTripPayment(id, paymentId, refundSchema.parse(await request.json()).refunded, user.email);
    return NextResponse.json(await tripDetail(id));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Takes off a payment recorded by mistake. */
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const user = await tripsAdmin();
    const { id, paymentId } = await params;
    await deleteTripPayment(id, paymentId, user.email);
    return NextResponse.json(await tripDetail(id));
  } catch (error) {
    return errorResponse(error);
  }
}
