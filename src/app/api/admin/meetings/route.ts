import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { isIsoDate, todayIso } from "@/lib/dates";
import { meetingSecretary } from "@/lib/meetings-admin-guard";
import { createMeeting, listMeetingsForAdmin } from "@/lib/meetings-query";

/**
 * Members' meetings, for whoever runs them. Works with the plugin off, so a
 * meeting can be prepared before anybody can see it; sending the notice
 * needs it on.
 */
export async function GET() {
  try {
    await meetingSecretary();
    return NextResponse.json({ meetings: await listMeetingsForAdmin() });
  } catch (error) {
    return errorResponse(error);
  }
}

const createSchema = z.object({
  title: z.string().trim().min(1, "Give the meeting a title.").max(200),
  startsAt: z.iso.datetime({ offset: true }),
  rollDate: z.string().refine(isIsoDate, "Choose a roll date.").optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await meetingSecretary();
    const body = createSchema.parse(await request.json());
    const meeting = await createMeeting({
      title: body.title,
      startsAt: new Date(body.startsAt),
      rollDate: body.rollDate ?? todayIso(),
      createdByEmail: user.email,
    });
    await logAudit(user.email, "create", "meeting", meeting.id, body.title);
    return NextResponse.json({ meeting }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
