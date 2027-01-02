import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { isIsoDate } from "@/lib/dates";
import { parsePapers } from "@/lib/meetings";
import { meetingSecretary } from "@/lib/meetings-admin-guard";
import { deleteMeeting, meetingForAdmin, updateMeeting } from "@/lib/meetings-query";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    await meetingSecretary();
    const data = await meetingForAdmin((await context.params).id);
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null));
const whole = (max: number) => z.number().int().min(0).max(max);

const patchSchema = z.object({
  title: z.string().trim().min(1, "Give the meeting a title.").max(200).optional(),
  startsAt: z.iso.datetime({ offset: true }).optional(),
  place: text(200).optional(),
  agenda: text(10_000).optional(),
  papers: z.string().max(10_000).optional(),
  rollDate: z.string().refine(isIsoDate, "Choose a roll date.").optional(),
  quorumPercent: whole(100).optional(),
  quorumMinimum: whole(100_000).optional(),
  proxiesCount: z.boolean().optional(),
  maxProxies: whole(50).optional(),
  noticeDays: whole(365).optional(),
  minutes: text(50_000).optional(),
  publishMinutes: z.boolean().optional(),
});

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = await meetingSecretary();
    const { id } = await context.params;
    const body = patchSchema.parse(await request.json());
    let papers;
    if (body.papers !== undefined) {
      const parsed = parsePapers(body.papers);
      if (!parsed.ok) throw new ApiError(400, "bad_papers", parsed.message);
      papers = parsed.papers;
    }
    const meeting = await updateMeeting(id, {
      ...body,
      startsAt: body.startsAt ? new Date(body.startsAt) : undefined,
      papers,
    });
    await logAudit(user.email, body.publishMinutes ? "publish-minutes" : "update", "meeting", meeting.id, meeting.title);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const user = await meetingSecretary();
    const meeting = await deleteMeeting((await context.params).id);
    await logAudit(user.email, "delete", "meeting", meeting.id, meeting.title);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
