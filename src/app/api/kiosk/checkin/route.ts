import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { kioskCheckInSchema, requireKiosk } from "@/lib/checkin-kiosk-guard";
import { kioskCheckIn } from "@/lib/checkin-kiosk-query";

/** Signs in the children a family picked, and says what to print. */
export async function POST(request: NextRequest) {
  try {
    const kiosk = await requireKiosk();
    const body = kioskCheckInSchema.parse(await request.json());
    return NextResponse.json(await kioskCheckIn(kiosk, body), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
