import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { occasionChangeSchema, occasionsAdmin } from "@/lib/occasions-guard";
import { moveOccasion, occasionDetail, updateOccasion } from "@/lib/occasions-query";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    await occasionsAdmin();
    return NextResponse.json(await occasionDetail((await params).id));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Saves the details and the booking, or moves the request on. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await occasionsAdmin();
    const { id } = await params;
    const change = occasionChangeSchema.parse(await request.json());
    if (change.action === "move") return NextResponse.json(await moveOccasion(id, change.to, { reason: change.reason, tell: change.tell }, user));
    const { names, contactName, contactEmail, contactPhone, preferredDates, notes, place, startsAt, durationMinutes, ministerId, roomId } = change;
    return NextResponse.json(
      await updateOccasion(id, { names, contactName, contactEmail, contactPhone, preferredDates, notes, place, startsAt, durationMinutes, ministerId, roomId }, user),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
