import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { kindSchema, occasionsAdmin } from "@/lib/occasions-guard";
import { registerAsCsv } from "@/lib/occasions-query";

/** A register as a spreadsheet. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  try {
    await occasionsAdmin();
    const kind = kindSchema.parse((await params).kind.toUpperCase());
    return new Response(await registerAsCsv(kind), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="register-of-${kind.toLowerCase()}s.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
