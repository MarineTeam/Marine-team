import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";
import { enrol, leavePlan, setReminders } from "@/lib/reading-plans-query";

/**
 * Starting a plan, changing the start or the reminders, and stopping. Members
 * only: progress needs somebody to belong to, and a reminder somewhere to go.
 */
async function member() {
  if (!(await isPluginEnabled("reading-plans"))) {
    return { refused: NextResponse.json({ error: "Not found" }, { status: 404 }) } as const;
  }
  const user = await getCurrentUser();
  if (!user) return { refused: NextResponse.json({ error: "Sign in to follow a plan." }, { status: 401 }) } as const;
  return { user } as const;
}

const startSchema = z.object({
  startedOn: z.string().max(10).nullish(),
  reminders: z.boolean().optional(),
});

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const who = await member();
    if ("refused" in who) return who.refused;
    const { slug } = await context.params;
    const body = startSchema.parse(await request.json().catch(() => ({})));
    const enrolment = await enrol(slug, who.user.id, body);
    return NextResponse.json({ ok: true, startedOn: enrolment.startedOn.toISOString().slice(0, 10) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

const patchSchema = z.object({ reminders: z.boolean() });

export async function PATCH(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const who = await member();
    if ("refused" in who) return who.refused;
    const { slug } = await context.params;
    const { reminders } = patchSchema.parse(await request.json());
    await setReminders(slug, who.user.id, reminders);
    return NextResponse.json({ ok: true, reminders });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const who = await member();
    if ("refused" in who) return who.refused;
    const { slug } = await context.params;
    await leavePlan(slug, who.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
