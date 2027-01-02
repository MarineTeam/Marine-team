import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { hireAdmin, keySchema } from "@/lib/hire-guard";
import { keyList, saveKey } from "@/lib/hire-query";

export async function GET() {
  try {
    await hireAdmin();
    return NextResponse.json({ keys: await keyList() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await hireAdmin();
    return NextResponse.json({ keys: await saveKey(null, keySchema.parse(await request.json()), user) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
