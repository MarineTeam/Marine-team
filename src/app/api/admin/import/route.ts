import { NextRequest, NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/lib/api-guard";
import { importRequestSchema } from "@/lib/csv-import";
import { ensureCanImport, importableKinds, importHistory, runImport } from "@/lib/csv-import-query";
import { ensureStaff } from "@/lib/permissions";

/**
 * Importing from a spreadsheet. People, households and the membership roll
 * behind `manage_people`; gifts behind `manage_giving` — each by whoever
 * keeps those records by hand.
 */

export async function GET() {
  try {
    const user = await ensureStaff();
    const kinds = await importableKinds(user);
    if (kinds.length === 0) throw new ApiError(403, "forbidden", "Forbidden");
    return NextResponse.json({ kinds, history: await importHistory(kinds) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await ensureStaff();
    const body = importRequestSchema.parse(await request.json());
    await ensureCanImport(user, body.kind);
    return NextResponse.json(await runImport(body.kind, body.text, body.filename ?? null, user), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
