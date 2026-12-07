import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { ensureCanImport, previewImport } from "@/lib/csv-import-query";
import { ensureStaff } from "@/lib/permissions";
import { importRequestSchema } from "@/lib/csv-import";

/** What an import would do, row by row, without doing any of it. */
export async function POST(request: NextRequest) {
  try {
    const user = await ensureStaff();
    const body = importRequestSchema.parse(await request.json());
    await ensureCanImport(user, body.kind);
    return NextResponse.json(await previewImport(body.kind, body.text));
  } catch (error) {
    return errorResponse(error);
  }
}
