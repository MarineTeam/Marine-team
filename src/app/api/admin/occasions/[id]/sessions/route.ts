import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { occasionsAdmin, sessionSchema } from "@/lib/occasions-guard";
import { addSession } from "@/lib/occasions-query";

/** Adds a preparation session. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await occasionsAdmin();
    return NextResponse.json(await addSession((await params).id, sessionSchema.parse(await request.json()), user), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
