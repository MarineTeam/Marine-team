import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { meetingSecretary } from "@/lib/meetings-admin-guard";
import { setAttendance } from "@/lib/meetings-query";

/** The register: present, apologies, or neither, for somebody on the roll. */
const schema = z.object({
  personId: z.string().min(1).max(40),
  status: z.enum(["PRESENT", "APOLOGIES"]).nullable(),
});

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await meetingSecretary();
    const { personId, status } = schema.parse(await request.json());
    await setAttendance((await context.params).id, personId, status, user.email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
