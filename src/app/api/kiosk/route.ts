import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { KIOSK_COOKIE } from "@/lib/checkin-kiosk";
import { requireKiosk } from "@/lib/checkin-kiosk-guard";
import { kioskState, unlinkKiosk } from "@/lib/checkin-kiosk-query";

export const dynamic = "force-dynamic";

/** What the tablet shows on its start screen: 401 until it's set up. */
export async function GET() {
  try {
    const kiosk = await requireKiosk();
    return NextResponse.json(await kioskState(kiosk), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

/** The tablet forgetting itself. */
export async function DELETE() {
  try {
    const kiosk = await requireKiosk();
    await unlinkKiosk(kiosk);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(KIOSK_COOKIE, "", { path: "/api/kiosk", maxAge: 0, httpOnly: true, sameSite: "strict" });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
