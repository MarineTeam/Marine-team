import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { kioskAdmin } from "@/lib/checkin-kiosk-guard";
import { searchFamilies } from "@/lib/checkin-kiosk-query";

export const dynamic = "force-dynamic";

/** Families with children, for the desk to print a check-in card for. */
export async function GET(request: NextRequest) {
  try {
    await kioskAdmin();
    const query = request.nextUrl.searchParams.get("q") ?? "";
    return NextResponse.json({ families: await searchFamilies(query.slice(0, 80)) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
