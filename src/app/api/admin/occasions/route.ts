import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { occasionsAdmin } from "@/lib/occasions-guard";
import { occasionList } from "@/lib/occasions-query";

export async function GET() {
  try {
    await occasionsAdmin();
    return NextResponse.json({ occasions: await occasionList() });
  } catch (error) {
    return errorResponse(error);
  }
}
