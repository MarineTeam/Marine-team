import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { createPlan, listPlansForAdmin } from "@/lib/reading-plans-query";

/**
 * Reading plans, for whoever builds them. Works with the plugin off, so a
 * plan can be written and checked before anybody can see it.
 */
export async function GET() {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_reading_plans");
    return NextResponse.json({ plans: await listPlansForAdmin() });
  } catch (error) {
    return errorResponse(error);
  }
}

const createSchema = z.object({ title: z.string().trim().min(1, "Give the plan a title.").max(200) });

export async function POST(request: NextRequest) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_reading_plans");
    const { title } = createSchema.parse(await request.json());
    const plan = await createPlan(title);
    await logAudit(user.email, "create", "reading-plan", plan.id, plan.title);
    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
