import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { hireAdmin } from "@/lib/hire-guard";
import { hireList } from "@/lib/hire-query";

export async function GET() {
  try {
    await hireAdmin();
    return NextResponse.json(await hireList());
  } catch (error) {
    return errorResponse(error);
  }
}
