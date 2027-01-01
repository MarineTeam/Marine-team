import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { undoImport } from "@/lib/csv-import-query";
import { ensureStaff } from "@/lib/permissions";

/** Removes what one import created — refused once any of it has been used. */
export async function POST(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await ensureStaff();
    const { id } = await context.params;
    return NextResponse.json(await undoImport(id, user));
  } catch (error) {
    return errorResponse(error);
  }
}
