import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { occasionsAdmin, sessionChangeSchema } from "@/lib/occasions-guard";
import { changeSession } from "@/lib/occasions-query";

type Params = { params: Promise<{ id: string; sessionId: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    await occasionsAdmin();
    const { id, sessionId } = await params;
    return NextResponse.json(await changeSession(id, sessionId, sessionChangeSchema.parse(await request.json())));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    await occasionsAdmin();
    const { id, sessionId } = await params;
    return NextResponse.json(await changeSession(id, sessionId, { remove: true }));
  } catch (error) {
    return errorResponse(error);
  }
}
