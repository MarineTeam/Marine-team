import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { CLEARANCE_KINDS } from "@/lib/clearance";
import { liftsKeeper } from "@/lib/lifts-guard";
import { liftsForAdmin, saveAreas, setLiftsRequire } from "@/lib/lifts-query";

export async function GET() {
  try {
    await liftsKeeper();
    return NextResponse.json(await liftsForAdmin());
  } catch (error) {
    return errorResponse(error);
  }
}

/** The list of areas, and what a driver needs to carry a child or an adult who needs care. Either or both. */
const schema = z.object({
  areas: z
    .array(z.object({ id: z.string().nullable(), name: z.string().max(80) }))
    .max(100)
    .optional(),
  requires: z.array(z.enum(CLEARANCE_KINDS)).optional(),
});

export async function PUT(request: NextRequest) {
  try {
    const user = await liftsKeeper();
    const input = schema.parse(await request.json());
    if (input.areas) await saveAreas(input.areas, user.email);
    if (input.requires) await setLiftsRequire([...new Set(input.requires)], user.email);
    return NextResponse.json({ ok: true, ...(await liftsForAdmin()) });
  } catch (error) {
    return errorResponse(error);
  }
}
