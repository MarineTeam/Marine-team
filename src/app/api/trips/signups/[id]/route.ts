import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { detailsSchema, tripsMember } from "@/lib/trips-guard";
import { updateMySignup, withdrawMySignup } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string }> };

/** A parent changes their child's medical and contact details. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await tripsMember();
    return NextResponse.json(await updateMySignup((await params).id, user, detailsSchema.parse(await request.json())));
  } catch (error) {
    return errorResponse(error);
  }
}

/** A parent withdraws their child. */
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const user = await tripsMember();
    return NextResponse.json(await withdrawMySignup((await params).id, user));
  } catch (error) {
    return errorResponse(error);
  }
}
