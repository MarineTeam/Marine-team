import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { meetingSecretary } from "@/lib/meetings-admin-guard";
import { minutesDraft } from "@/lib/meetings-query";

/** A first draft of the minutes from the register and the results, for the secretary to correct. */
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await meetingSecretary();
    return NextResponse.json({ minutes: await minutesDraft((await context.params).id) });
  } catch (error) {
    return errorResponse(error);
  }
}
