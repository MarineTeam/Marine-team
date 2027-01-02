import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { hireAdmin, hirerSchema } from "@/lib/hire-guard";
import { saveHirer } from "@/lib/hire-query";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await hireAdmin();
    return NextResponse.json({ hirers: await saveHirer((await params).id, hirerSchema.parse(await request.json()), user) });
  } catch (error) {
    return errorResponse(error);
  }
}
