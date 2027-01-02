import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { familyMember } from "@/lib/checkin-kiosk-guard";
import { myFamilyCode, replaceMyFamilyCode } from "@/lib/checkin-kiosk-query";

export const dynamic = "force-dynamic";

/** The member's family code for the tablet at the door. */
export async function GET() {
  try {
    const user = await familyMember();
    return NextResponse.json({ card: await myFamilyCode(user) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

/** A new code: the old one stops working. */
export async function POST() {
  try {
    const user = await familyMember();
    return NextResponse.json({ card: await replaceMyFamilyCode(user) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
