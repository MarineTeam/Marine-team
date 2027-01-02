import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { paymentSchema, tripsAdmin } from "@/lib/trips-guard";
import { recordPayment, tripDetail } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string; signupId: string }> };

/** Money handed over, or paid into the bank. */
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const user = await tripsAdmin();
    const { id, signupId } = await params;
    await recordPayment(id, signupId, paymentSchema.parse(await request.json()), user.email);
    return NextResponse.json(await tripDetail(id), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
