import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { feeChangeSchema, occasionsAdmin } from "@/lib/occasions-guard";
import { changeFee } from "@/lib/occasions-query";

type Params = { params: Promise<{ id: string; feeId: string }> };

/** Marks a fee paid, or unpaid again. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await occasionsAdmin();
    const { id, feeId } = await params;
    return NextResponse.json(await changeFee(id, feeId, feeChangeSchema.parse(await request.json()), user));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Deletes an unpaid fee. */
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const user = await occasionsAdmin();
    const { id, feeId } = await params;
    return NextResponse.json(await changeFee(id, feeId, { remove: true }, user));
  } catch (error) {
    return errorResponse(error);
  }
}
