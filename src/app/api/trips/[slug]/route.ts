import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { signupSchema, tripsMember, tripsOn } from "@/lib/trips-guard";
import { signUp, tripPage } from "@/lib/trips-query";

type Params = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    await tripsOn();
    return NextResponse.json(await tripPage((await params).slug, await getCurrentUser()));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Signs a child up, with the parent's consent. */
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const user = await tripsMember();
    // The schema only accepts agreed: true, so a parsed body is consent given.
    const input = signupSchema.parse(await request.json());
    return NextResponse.json(await signUp((await params).slug, user, input), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
