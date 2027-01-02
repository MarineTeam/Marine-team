import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { leaderPhoneSchema, tripsAdmin } from "@/lib/trips-guard";
import { changeLeader, removeLeader, tripDetail } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string; leaderId: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    await tripsAdmin();
    const { id, leaderId } = await params;
    await changeLeader(id, leaderId, leaderPhoneSchema.parse(await request.json()).phone);
    return NextResponse.json(await tripDetail(id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const user = await tripsAdmin();
    const { id, leaderId } = await params;
    await removeLeader(id, leaderId, user.email);
    return NextResponse.json(await tripDetail(id));
  } catch (error) {
    return errorResponse(error);
  }
}
