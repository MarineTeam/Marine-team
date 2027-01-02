import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { careUser, noteSchema } from "@/lib/pastoral-guard";
import { addNote } from "@/lib/pastoral-query";

/** Adds to the leads' notes. Pastoral leads only. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, role } = await careUser();
    const { id } = await params;
    return NextResponse.json(await addNote(id, noteSchema.parse(await request.json()).body, user, role), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
