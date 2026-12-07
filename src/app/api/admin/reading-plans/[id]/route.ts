import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { deletePlan, planForEditor, savePlan } from "@/lib/reading-plans-query";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_reading_plans");
    const { id } = await context.params;
    const plan = await planForEditor(id);
    if (!plan) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ plan });
  } catch (error) {
    return errorResponse(error);
  }
}

const patchSchema = z.object({
  title: z.string().trim().min(1, "Give the plan a title.").max(200).optional(),
  slug: z.string().trim().max(80).optional(),
  description: z.string().max(5000).nullish(),
  published: z.boolean().optional(),
  startsOn: z.string().max(10).nullish(),
  version: z.string().max(12).nullish(),
  seriesId: z.string().max(40).nullish(),
  // Generous: a year of days with notes is long, and the rules check it.
  daysText: z.string().max(200_000).optional(),
});

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_reading_plans");
    const { id } = await context.params;
    const body = patchSchema.parse(await request.json());
    const plan = await savePlan(id, {
      ...body,
      description: body.description === undefined ? undefined : body.description,
      startsOn: body.startsOn === undefined ? undefined : body.startsOn || null,
      version: body.version === undefined ? undefined : body.version || null,
      seriesId: body.seriesId === undefined ? undefined : body.seriesId || null,
    });
    await logAudit(user.email, "update", "reading-plan", plan.id, plan.title);
    return NextResponse.json({ plan: await planForEditor(plan.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Deleting a plan deletes everybody's progress on it, so the screen asks first. */
export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_reading_plans");
    const { id } = await context.params;
    const plan = await planForEditor(id);
    if (!plan) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await deletePlan(id);
    await logAudit(user.email, "delete", "reading-plan", id, `${plan.title} (${plan.readers} reading)`);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
