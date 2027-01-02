import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { tripSchema, tripsAdmin } from "@/lib/trips-guard";
import { saveTrip, tripDetail } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    await tripsAdmin();
    return NextResponse.json(await tripDetail((await params).id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const user = await tripsAdmin();
    const { id } = await params;
    await saveTrip(id, tripSchema.parse(await request.json()), user.email);
    return NextResponse.json(await tripDetail(id));
  } catch (error) {
    return errorResponse(error);
  }
}
