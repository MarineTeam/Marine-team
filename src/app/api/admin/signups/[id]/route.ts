import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { isIsoDate } from "@/lib/dates";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { MAX_LABEL, MAX_SLOTS } from "@/lib/signups";
import { announceSheet, deleteSheet, sheetForAdmin, updateSheet } from "@/lib/signups-query";

type Context = { params: Promise<{ id: string }> };

async function organiser() {
  const user = await ensureStaff();
  await ensureCapability(user, "manage_signups");
  return user;
}

export async function GET(_request: NextRequest, context: Context) {
  try {
    await organiser();
    const { id } = await context.params;
    const sheet = await sheetForAdmin(id);
    if (!sheet) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ sheet });
  } catch (error) {
    return errorResponse(error);
  }
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null));

const patchSchema = z.object({
  title: z.string().trim().min(1, "Give the sheet a title.").max(200).optional(),
  description: text(2000).optional(),
  deliveryDetails: text(1000).optional(),
  dietaryNotes: text(1000).optional(),
  closesAt: z.iso.datetime({ offset: true }).nullish(),
  published: z.boolean().optional(),
  announce: z.boolean().optional(),
  slots: z
    .array(
      z.object({
        id: z.string().max(40).optional(),
        label: z.string().max(MAX_LABEL * 2),
        on: z
          .string()
          .nullish()
          .refine((value) => !value || isIsoDate(value), "That isn't a date."),
        places: z.number().int(),
      }),
    )
    .max(MAX_SLOTS * 2)
    .optional(),
});

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = await organiser();
    const { id } = await context.params;
    const body = patchSchema.parse(await request.json());
    const { justPublished } = await updateSheet(id, {
      title: body.title,
      description: body.description,
      deliveryDetails: body.deliveryDetails,
      dietaryNotes: body.dietaryNotes,
      closesAt: body.closesAt === undefined ? undefined : body.closesAt ? new Date(body.closesAt) : null,
      published: body.published,
      slots: body.slots?.map((slot) => ({ ...slot, on: slot.on || null })),
    });
    if (justPublished && body.announce) await announceSheet(id);
    await logAudit(user.email, justPublished ? "publish" : "update", "signup-sheet", id, body.title ?? "");
    return NextResponse.json({ sheet: await sheetForAdmin(id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const user = await organiser();
    const { id } = await context.params;
    const sheet = await sheetForAdmin(id);
    if (!sheet) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await deleteSheet(id);
    await logAudit(user.email, "delete", "signup-sheet", id, sheet.title);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
