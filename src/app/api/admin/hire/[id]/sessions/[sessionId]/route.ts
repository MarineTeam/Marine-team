import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { hireAdmin } from "@/lib/hire-guard";
import { removeSession } from "@/lib/hire-query";

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  try {
    const user = await hireAdmin();
    const { id, sessionId } = await params;
    return NextResponse.json(await removeSession(id, sessionId, user));
  } catch (error) {
    return errorResponse(error);
  }
}
