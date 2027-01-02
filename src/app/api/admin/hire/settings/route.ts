import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { hireAdmin, settingsSchema } from "@/lib/hire-guard";
import { hireSettings, saveHireSettings } from "@/lib/hire-query";

export async function GET() {
  try {
    await hireAdmin();
    return NextResponse.json(await hireSettings());
  } catch (error) {
    return errorResponse(error);
  }
}

/** The rooms offered and their prices, the agreement, and how to pay. */
export async function PUT(request: NextRequest) {
  try {
    const user = await hireAdmin();
    return NextResponse.json(await saveHireSettings(settingsSchema.parse(await request.json()), user));
  } catch (error) {
    return errorResponse(error);
  }
}
