import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { careUser, visitSchema } from "@/lib/pastoral-guard";
import { logVisit } from "@/lib/pastoral-query";

/** Records a visit. Anybody on the care team. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, role } = await careUser();
    const { id } = await params;
    return NextResponse.json(await logVisit(id, visitSchema.parse(await request.json()), user, role), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
