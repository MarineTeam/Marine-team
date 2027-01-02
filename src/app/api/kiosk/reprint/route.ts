import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { reprintSchema, requireKiosk } from "@/lib/checkin-kiosk-guard";
import { kioskReprint } from "@/lib/checkin-kiosk-query";

/** A child's label again. Never the collection slip. */
export async function POST(request: NextRequest) {
  try {
    const kiosk = await requireKiosk();
    const body = reprintSchema.parse(await request.json());
    return NextResponse.json(await kioskReprint(kiosk, body), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
