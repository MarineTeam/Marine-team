import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { kioskAdmin, kioskPatchSchema } from "@/lib/checkin-kiosk-guard";
import { revokeKiosk, updateKiosk } from "@/lib/checkin-kiosk-query";

type Params = { params: Promise<{ id: string }> };

/** Renames a tablet, changes its labels, or makes a new setup code. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await kioskAdmin();
    const body = kioskPatchSchema.parse(await request.json());
    return NextResponse.json(await updateKiosk((await params).id, body, user.email), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Signs a tablet out. */
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const user = await kioskAdmin();
    return NextResponse.json({ kiosk: await revokeKiosk((await params).id, user.email) });
  } catch (error) {
    return errorResponse(error);
  }
}
