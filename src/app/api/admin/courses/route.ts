import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { courseRunner } from "@/lib/courses-guard";
import { createCourse, listForAdmin } from "@/lib/courses-query";

export async function GET() {
  try {
    await courseRunner();
    return NextResponse.json({ courses: await listForAdmin() });
  } catch (error) {
    return errorResponse(error);
  }
}

const schema = z.object({ title: z.string().trim().min(1, "Give it a name.").max(120) });

/** Starts a course, as a draft. */
export async function POST(request: NextRequest) {
  try {
    const user = await courseRunner();
    const { title } = schema.parse(await request.json());
    return NextResponse.json(await createCourse(title, user.email), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
