import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { concernUser, raiseSchema } from "@/lib/concerns-guard";
import { myConcerns, raise, raisePage } from "@/lib/concerns-query";

/** Who a concern can go to, and what this person has raised. */
export async function GET() {
  try {
    const user = await concernUser();
    const [page, mine] = await Promise.all([raisePage(), myConcerns(user.id)]);
    return NextResponse.json({ ...page, mine });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Raises a concern. */
export async function POST(request: NextRequest) {
  try {
    const user = await concernUser();
    return NextResponse.json(await raise(raiseSchema.parse(await request.json()), user), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
