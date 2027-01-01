import { NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/lib/api-guard";
import { emailConfigured, sendEmailMessage } from "@/lib/email";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { weekOf } from "@/lib/weekly-email";
import { assembleDigest, renderCopy, weeklySettings } from "@/lib/weekly-email-query";

/**
 * This week's email, to whoever pressed the button — the one thing that makes
 * a mistake in a message to everybody survivable is having read it in a real
 * inbox first. Their own copy, rota included, marked as a test.
 */
export async function POST() {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_users");
    if (!emailConfigured()) {
      throw new ApiError(400, "email_unconfigured", "Email isn't set up on this site — RESEND_API_KEY and EMAIL_FROM are needed.");
    }
    const now = new Date();
    const settings = await weeklySettings();
    const copy = await renderCopy(user.id, await assembleDigest(now, settings.intro), weekOf(now));
    if (!copy) throw new ApiError(400, "nothing", "There's nothing in this week's email for you to be sent.");
    await sendEmailMessage({ to: user.email, ...copy, subject: `[Test] ${copy.subject}` });
    return NextResponse.json({ ok: true, to: user.email });
  } catch (error) {
    return errorResponse(error);
  }
}
