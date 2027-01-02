import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { courseRunner, courseSchema, keepsRoll } from "@/lib/courses-guard";
import { courseForAdmin, deleteCourse, saveCourse } from "@/lib/courses-query";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    const user = await courseRunner();
    const { id } = await context.params;
    return NextResponse.json(await courseForAdmin(id, await keepsRoll(user)));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Saves the details, the settings and the sessions together. */
export async function PUT(request: NextRequest, context: Context) {
  try {
    const user = await courseRunner();
    const { id } = await context.params;
    await saveCourse(id, courseSchema.parse(await request.json()), user.email);
    return NextResponse.json(await courseForAdmin(id, await keepsRoll(user)));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const user = await courseRunner();
    const { id } = await context.params;
    await deleteCourse(id, user.email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
