import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";
import { markDay } from "@/lib/reading-plans-query";

const bodySchema = z.object({ read: z.boolean() });

/** Ticking a day read, or unticking it. Any day, in any order. */
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ slug: string; day: string }> },
) {
  try {
    if (!(await isPluginEnabled("reading-plans"))) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to follow a plan." }, { status: 401 });
    const { slug, day } = await context.params;
    const number = Number(day);
    if (!Number.isInteger(number) || number < 1) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const { read } = bodySchema.parse(await request.json());
    const progress = await markDay(slug, user.id, number, read);
    return NextResponse.json({ ok: true, progress });
  } catch (error) {
    return errorResponse(error);
  }
}
