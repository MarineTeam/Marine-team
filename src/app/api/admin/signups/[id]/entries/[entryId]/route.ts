import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { removeEntry } from "@/lib/signups-query";

/** Taking somebody's name off a slot. They are told. */
export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string; entryId: string }> }) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_signups");
    const { id, entryId } = await context.params;
    const entry = await removeEntry(id, entryId);
    await logAudit(user.email, "remove-entry", "signup-sheet", id, entry.slot.label);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
