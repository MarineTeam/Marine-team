import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/db";
import { enquirySchema, occasionsOn } from "@/lib/occasions-guard";
import { enquire, myOccasions } from "@/lib/occasions-query";
import { rateLimitResponse, windowStart } from "@/lib/rate-limit";

/** What the signed-in person has asked for. Nothing for anybody else. */
export async function GET() {
  try {
    await occasionsOn();
    const user = await getCurrentUser();
    return NextResponse.json({ mine: user ? await myOccasions(user) : [] });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * An enquiry, signed in or not. Three an hour from one address, and thirty an
 * hour across the site — more than any parish gets, and a ceiling on a script.
 */
export async function POST(request: NextRequest) {
  try {
    await occasionsOn();
    const input = enquirySchema.parse(await request.json());
    // A filled-in honeypot gets a thank-you and nothing else.
    if (input.website?.trim()) return NextResponse.json({ id: null }, { status: 201 });
    const limited =
      (await rateLimitResponse(() => prisma.occasion.count({ where: { createdAt: { gte: windowStart(3600) } } }), 30)) ??
      (await rateLimitResponse(
        () => prisma.occasion.count({ where: { contactEmail: input.contactEmail.toLowerCase(), createdAt: { gte: windowStart(3600) } } }),
        3,
      ));
    if (limited) return limited;
    const { website: _website, ...enquiry } = input;
    void _website;
    return NextResponse.json(await enquire(enquiry, await getCurrentUser()), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
