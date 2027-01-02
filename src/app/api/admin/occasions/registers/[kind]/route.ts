import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { entrySchema, kindSchema, nextNumberSchema, occasionsAdmin } from "@/lib/occasions-guard";
import { makeEntry, register, setNextNumber } from "@/lib/occasions-query";

type Params = { params: Promise<{ kind: string }> };

const kindOf = async (params: Params["params"]) => kindSchema.parse((await params).kind.toUpperCase());

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    await occasionsAdmin();
    return NextResponse.json(await register(await kindOf(params)));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Makes an entry: from a service that has happened, or copied in from a paper book. */
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const user = await occasionsAdmin();
    const kind = await kindOf(params);
    return NextResponse.json(await makeEntry(kind, entrySchema(kind).parse(await request.json()), user), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Where the numbering carries on from. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await occasionsAdmin();
    return NextResponse.json(await setNextNumber(await kindOf(params), nextNumberSchema.parse(await request.json()).nextNumber, user));
  } catch (error) {
    return errorResponse(error);
  }
}
