import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { noteSchema, occasionsAdmin } from "@/lib/occasions-guard";
import { addRegisterNote } from "@/lib/occasions-query";

/** A note in the margin of a register entry. The entry itself never changes. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ entryId: string }> }) {
  try {
    const user = await occasionsAdmin();
    return NextResponse.json(await addRegisterNote((await params).entryId, noteSchema.parse(await request.json()).body, user), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
