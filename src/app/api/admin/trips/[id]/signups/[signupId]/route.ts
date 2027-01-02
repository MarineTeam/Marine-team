import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { signupChangeSchema, tripsAdmin } from "@/lib/trips-guard";
import { changeSignup, tripDetail } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string; signupId: string }> };

/** Moves a child on or off the waiting list, funds a place, or notes something. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await tripsAdmin();
    const { id, signupId } = await params;
    await changeSignup(id, signupId, signupChangeSchema.parse(await request.json()), user.email);
    return NextResponse.json(await tripDetail(id));
  } catch (error) {
    return errorResponse(error);
  }
}
