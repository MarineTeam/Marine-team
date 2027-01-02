import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { tripSchema, tripsAdmin } from "@/lib/trips-guard";
import { saveTrip, tripList } from "@/lib/trips-query";

export async function GET() {
  try {
    await tripsAdmin();
    return NextResponse.json({ trips: await tripList() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await tripsAdmin();
    const id = await saveTrip(null, tripSchema.parse(await request.json()), user.email);
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
