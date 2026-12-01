import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { changeFeedback, deleteFeedback } from "@/lib/feedback-query";
import { ensureCapability, ensureStaff } from "@/lib/permissions";

const patchSchema = z.object({
  // DUPLICATE is reached by naming the original, never set on its own.
  status: z.enum(["NEW", "ACCEPTED", "DONE", "DECLINED"]).optional(),
  reply: z.string().max(2000).nullish(),
  note: z.string().max(2000).nullish(),
  duplicateOfId: z.string().trim().min(1).max(64).nullish(),
});

/** One triage action: a status, a reply, a note, or marking it the same as another. */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_plugins");
    const { id } = await context.params;
    const body = patchSchema.parse(await request.json());

    const { notified } = await changeFeedback(
      id,
      {
        status: body.status,
        reply: body.reply,
        note: body.note,
        duplicateOfId: body.duplicateOfId,
      },
      user.email,
    );

    // What was said never goes in the audit log — a report can be about
    // anything, and the log is read by more people than the queue is.
    const detail =
      body.duplicateOfId !== undefined
        ? body.duplicateOfId
          ? `merged into ${body.duplicateOfId}`
          : "unmerged"
        : [body.status, body.reply !== undefined ? "replied" : null, notified ? `told ${notified}` : null]
            .filter(Boolean)
            .join(" · ");
    await logAudit(user.email, "update", "feedback", id, detail || null);
    return NextResponse.json({ ok: true, notified });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_plugins");
    const { id } = await context.params;
    const removed = await deleteFeedback(id);
    if (!removed) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await logAudit(user.email, "delete", "feedback", id, removed.kind);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
