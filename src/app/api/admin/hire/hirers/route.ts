import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { hireAdmin, hirerSchema } from "@/lib/hire-guard";
import { hirerList, saveHirer } from "@/lib/hire-query";

export async function GET() {
  try {
    await hireAdmin();
    return NextResponse.json({ hirers: await hirerList() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await hireAdmin();
    return NextResponse.json({ hirers: await saveHirer(null, hirerSchema.parse(await request.json()), user) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
