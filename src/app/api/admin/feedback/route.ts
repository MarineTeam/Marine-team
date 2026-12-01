import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { feedbackQueue } from "@/lib/feedback-query";
import { ensureCapability, ensureStaff } from "@/lib/permissions";

/**
 * The "Tell us" queue, behind `manage_plugins`: whoever decides what the site
 * does is who hears what is wrong with it and what people want from it.
 * Readable whether or not the plugin is on, so nothing already sent is lost
 * by switching it off.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_plugins");
    const view = request.nextUrl.searchParams.get("view") === "closed" ? "closed" : "open";
    return NextResponse.json({ items: await feedbackQueue(view) });
  } catch (error) {
    return errorResponse(error);
  }
}
