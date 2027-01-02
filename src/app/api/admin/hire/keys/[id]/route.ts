import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { hireAdmin, keySchema } from "@/lib/hire-guard";
import { deleteKey, saveKey } from "@/lib/hire-query";

type Params = { params: Promise<{ id: string }> };

/** Who has the key now — nobody, when it's come back. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await hireAdmin();
    return NextResponse.json({ keys: await saveKey((await params).id, keySchema.parse(await request.json()), user) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const user = await hireAdmin();
    return NextResponse.json({ keys: await deleteKey((await params).id, user) });
  } catch (error) {
    return errorResponse(error);
  }
}
