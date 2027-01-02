import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { lookupSchema, requireKiosk } from "@/lib/checkin-kiosk-guard";
import { lookupFamily } from "@/lib/checkin-kiosk-query";

/** A family, from a scanned code or a phone number. */
export async function POST(request: NextRequest) {
  try {
    const kiosk = await requireKiosk();
    const body = lookupSchema.parse(await request.json());
    return NextResponse.json(await lookupFamily(kiosk, body), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
