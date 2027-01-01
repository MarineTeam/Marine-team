import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";
import { MAX_NOTE } from "@/lib/signups";
import { leavePlace, takePlace } from "@/lib/signups-query";

/**
 * Putting your name down for a slot, changing what you said you'd bring, and
 * taking your name off. Members only: a place needs somebody to belong to,
 * and a reminder somewhere to go.
 */
async function member() {
  if (!(await isPluginEnabled("signups"))) {
    return { refused: NextResponse.json({ error: "Not found" }, { status: 404 }) } as const;
  }
  const user = await getCurrentUser();
  if (!user) return { refused: NextResponse.json({ error: "Sign in to put your name down." }, { status: 401 }) } as const;
  return { user } as const;
}

type Context = { params: Promise<{ slug: string; slotId: string }> };

const takeSchema = z.object({ note: z.string().max(MAX_NOTE * 2).nullish() });

export async function POST(request: NextRequest, context: Context) {
  try {
    const who = await member();
    if ("refused" in who) return who.refused;
    const { slug, slotId } = await context.params;
    const { note } = takeSchema.parse(await request.json().catch(() => ({})));
    const entry = await takePlace(slug, slotId, who.user.id, note);
    return NextResponse.json({ ok: true, note: entry.note });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const who = await member();
    if ("refused" in who) return who.refused;
    const { slug, slotId } = await context.params;
    await leavePlace(slug, slotId, who.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
