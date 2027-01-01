import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { emailConfigured } from "@/lib/email";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";
import { nextSendAt, weekOf } from "@/lib/weekly-email";
import { assembleDigest, renderCopy, weeklyHistory, weeklyReach, weeklySettings } from "@/lib/weekly-email-query";

/**
 * The weekly email's settings, this week's preview, and what has gone out.
 *
 * Behind `manage_users`, the same grant as announcements: writing to every
 * member every week is closer to holding the membership list than to booking
 * the hall.
 */

const settingsSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  intro: z.string().trim().max(1000).nullable(),
});

export async function GET() {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_users");
    const now = new Date();
    const [settings, pluginOn, reach, history] = await Promise.all([
      weeklySettings(),
      isPluginEnabled("weekly-email"),
      weeklyReach(),
      weeklyHistory(),
    ]);
    const sentThisWeek = await prisma.broadcast.count({ where: { kind: "WEEKLY", weekOf: weekOf(now) } });

    // What this week's would say to the person looking — their own rota and all.
    const digest = await assembleDigest(now, settings.intro);
    const copy = await renderCopy(user.id, digest, weekOf(now));

    return NextResponse.json({
      settings,
      pluginOn,
      emailConfigured: emailConfigured(),
      reach,
      nextSendAt: nextSendAt(now, settings.weekday, sentThisWeek > 0),
      preview: copy ? { subject: copy.subject, html: copy.html } : null,
      counts: { news: digest.news.length, events: digest.events.length, sermons: digest.sermons.length },
      history,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_users");
    const body = settingsSchema.parse(await request.json());
    const intro = body.intro || null;
    await prisma.weeklyEmailSettings.upsert({
      where: { id: "singleton" },
      create: { weekday: body.weekday, intro },
      update: { weekday: body.weekday, intro },
    });
    await logAudit(user.email, "update", "weekly-email", "singleton", `weekday ${body.weekday}`);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
