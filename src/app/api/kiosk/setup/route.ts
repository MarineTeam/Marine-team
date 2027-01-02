import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { KIOSK_COOKIE, KIOSK_COOKIE_DAYS } from "@/lib/checkin-kiosk";
import { ensureKioskEnabled, setupSchema } from "@/lib/checkin-kiosk-guard";
import { linkKiosk } from "@/lib/checkin-kiosk-query";

/**
 * Sets a tablet up from the code made in admin. The secret goes into a cookie
 * the page's script can't read, sent only to the tablet's own API.
 */
export async function POST(request: NextRequest) {
  try {
    await ensureKioskEnabled();
    const { code } = setupSchema.parse(await request.json());
    const { token, name } = await linkKiosk(code);
    const response = NextResponse.json({ name });
    response.cookies.set(KIOSK_COOKIE, token, {
      path: "/api/kiosk",
      httpOnly: true,
      sameSite: "strict",
      secure: request.nextUrl.protocol === "https:",
      maxAge: KIOSK_COOKIE_DAYS * 24 * 60 * 60,
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
