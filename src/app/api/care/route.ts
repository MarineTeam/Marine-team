import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { careUser, openCaseSchema } from "@/lib/pastoral-guard";
import { careList, openCase } from "@/lib/pastoral-query";

/** The care list. */
export async function GET() {
  try {
    const { user, role } = await careUser();
    return NextResponse.json(await careList(user, role));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Puts somebody on the list. Pastoral leads only. */
export async function POST(request: NextRequest) {
  try {
    const { user, role } = await careUser();
    return NextResponse.json(await openCase(openCaseSchema.parse(await request.json()), user, role), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
