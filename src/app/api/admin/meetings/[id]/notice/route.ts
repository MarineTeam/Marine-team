import { NextRequest, NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { meetingSecretary } from "@/lib/meetings-admin-guard";
import { sendNotice } from "@/lib/meetings-query";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * Sending the notice: to everybody on the roll with an account, once. Answers
 * with the members who have no account, whose notice has to go another way.
 */
export async function POST(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await meetingSecretary();
    if (!(await isPluginEnabled("meetings"))) {
      throw new ApiError(409, "plugin_off", "Switch on Members' meetings first, or the notice links to a page nobody can open.");
    }
    const { id } = await context.params;
    const sent = await sendNotice(id);
    await logAudit(user.email, "send-notice", "meeting", id, `${sent.notified} notified`);
    return NextResponse.json(sent);
  } catch (error) {
    return errorResponse(error);
  }
}
