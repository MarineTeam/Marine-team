import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/**
 * Turns the weekly email off for whoever the token belongs to.
 *
 * POST only. This is the address a mail app calls for one-click unsubscribe
 * (RFC 8058, the List-Unsubscribe-Post header), and the button on the page
 * the email's own link opens. Never GET: link scanners and previewers fetch
 * every link in an email, and a GET that unsubscribed would turn people off
 * without them ever pressing anything.
 *
 * No sign-in, deliberately — the token is the proof, and somebody leaving a
 * mailing list should not have to remember a password to do it. It turns off
 * the weekly email only; urgent announcements are a separate choice, made in
 * Settings.
 */
export async function POST(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || token.length > 100) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const changed = await prisma.user.updateMany({ where: { emailToken: token }, data: { weeklyEmail: false } });
  if (changed.count === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
