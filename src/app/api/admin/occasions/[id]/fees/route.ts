import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { feeSchema, occasionsAdmin } from "@/lib/occasions-guard";
import { addFee } from "@/lib/occasions-query";

/** Adds a fee, unpaid. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await occasionsAdmin();
    return NextResponse.json(await addFee((await params).id, feeSchema.parse(await request.json()), user), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
