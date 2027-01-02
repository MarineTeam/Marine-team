import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { kioskAdmin, kioskSchema } from "@/lib/checkin-kiosk-guard";
import { createKiosk, listKiosks } from "@/lib/checkin-kiosk-query";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await kioskAdmin();
    return NextResponse.json({ kiosks: await listKiosks() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Adds a tablet. The setup code comes back once and is never shown again. */
export async function POST(request: NextRequest) {
  try {
    const user = await kioskAdmin();
    const body = kioskSchema.parse(await request.json());
    return NextResponse.json(await createKiosk(body, user.email), { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
