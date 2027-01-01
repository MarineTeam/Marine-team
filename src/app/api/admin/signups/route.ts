import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { createSheet, listSheetsForAdmin } from "@/lib/signups-query";

/**
 * Sign-up sheets, for whoever runs them. Works with the plugin off, so a
 * sheet can be set up before anybody can see it.
 */
export async function GET() {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_signups");
    return NextResponse.json({ sheets: await listSheetsForAdmin() });
  } catch (error) {
    return errorResponse(error);
  }
}

const createSchema = z.object({
  title: z.string().trim().min(1, "Give the sheet a title.").max(200),
  kind: z.enum(["SHEET", "MEAL_TRAIN"]).default("SHEET"),
  householdId: z.string().max(40).nullish(),
  followUpId: z.string().max(40).nullish(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_signups");
    const body = createSchema.parse(await request.json());
    const sheet = await createSheet({ ...body, createdByEmail: user.email });
    await logAudit(user.email, "create", "signup-sheet", sheet.id, sheet.title);
    return NextResponse.json({ sheet }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
