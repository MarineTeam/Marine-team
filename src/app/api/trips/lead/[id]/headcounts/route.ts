import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { headcountSchema, tripLeader } from "@/lib/trips-guard";
import { saveHeadcount } from "@/lib/trips-query";

type Params = { params: Promise<{ id: string }> };

/** A headcount taken on a phone, sent when it had signal. */
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const user = await tripLeader(id);
    const result = await saveHeadcount(id, headcountSchema.parse(await request.json()), user.email);
    return NextResponse.json(result, { status: result.saved ? 201 : 200 });
  } catch (error) {
    return errorResponse(error);
  }
}
