import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { isIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { weekStart } from "@/lib/hire";
import { enquirySchema, hireOn } from "@/lib/hire-guard";
import { availability, enquire, hireRooms } from "@/lib/hire-query";
import { rateLimitResponse, windowStart } from "@/lib/rate-limit";

/** The rooms, their prices, a week's availability (times only), and the agreement. Public. */
export async function GET(request: NextRequest) {
  try {
    await hireOn();
    const asked = request.nextUrl.searchParams.get("from") ?? "";
    const from = weekStart(isIsoDate(asked) ? (asked as IsoDate) : todayIso());
    const [rooms, busy, settings] = await Promise.all([hireRooms(), availability(from), prisma.hireSettings.findUnique({ where: { id: "hire" } })]);
    return NextResponse.json({ from, rooms, busy, agreement: settings?.agreement ?? "" });
  } catch (error) {
    return errorResponse(error);
  }
}

/** An enquiry, from anybody: three an hour from one address, thirty across the site. */
export async function POST(request: NextRequest) {
  try {
    await hireOn();
    const input = enquirySchema.parse(await request.json());
    if (input.website?.trim()) return NextResponse.json({ id: null }, { status: 201 });
    const limited =
      (await rateLimitResponse(() => prisma.hire.count({ where: { createdAt: { gte: windowStart(3600) } } }), 30)) ??
      (await rateLimitResponse(
        () => prisma.hire.count({ where: { contactEmail: input.contactEmail.toLowerCase(), createdAt: { gte: windowStart(3600) } } }),
        3,
      ));
    if (limited) return limited;
    const { website: _website, agreed: _agreed, ...enquiry } = input;
    void _website;
    void _agreed;
    return NextResponse.json(await enquire(enquiry), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
