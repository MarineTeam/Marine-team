import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { leaderSchema, tripsAdmin } from "@/lib/trips-guard";
import { addLeader, tripDetail } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const user = await tripsAdmin();
    const { id } = await params;
    const { email, phone } = leaderSchema.parse(await request.json());
    await addLeader(id, email, phone, user.email);
    return NextResponse.json(await tripDetail(id), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
