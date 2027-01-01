import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { toCsv } from "@/lib/csv";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/giving";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { TICKET_CURRENCY } from "@/lib/tickets";
import { positionsFor } from "@/lib/tickets-query";

/**
 * Who is coming.
 *
 * Also the printable version: whoever is on the door wants a list on paper,
 * and `?format=csv` is what a spreadsheet and a mail-merge both take.
 */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_events");
    const { id } = await context.params;

    const event = await prisma.event.findUnique({
      where: { id },
      select: { title: true, slug: true, price: true },
    });
    if (!event) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const [rows, positions] = await Promise.all([
      prisma.eventRegistration.findMany({
        where: { eventId: id },
        orderBy: [{ status: "asc" }, { createdAt: "asc" }],
        // The pay token and checkout are left out on purpose: the first is a
        // password for somebody else's pay page, and neither is the
        // organiser's business.
        omit: { payToken: true, checkoutId: true },
        include: { user: { select: { id: true, email: true } } },
      }),
      positionsFor(id),
    ]);
    const registrations = rows.map((row) => ({ ...row, money: positions.get(row.id) ?? null }));
    // Money columns only where there was ever money: a free event's list
    // stays the shape it always was.
    const money = event.price !== null || registrations.some((row) => (row.money?.paid ?? 0) + (row.money?.refunded ?? 0) > 0);
    const pounds = (pence: number) => formatMoney(pence, TICKET_CURRENCY, "en-GB");

    if (new URL(request.url).searchParams.get("format") !== "csv") {
      return NextResponse.json({ registrations });
    }

    const csv = toCsv(
      registrations.map((registration) => ({
        Name: registration.name,
        Email: registration.email,
        Phone: registration.phone ?? "",
        Guests: registration.guests,
        Places: 1 + registration.guests,
        Status: registration.status,
        // Whether they are a member matters for a follow-up letter, and is
        // the one thing the list can say that the sign-up form didn't ask.
        Member: registration.userId ? "yes" : "no",
        Note: registration.note ?? "",
        "Signed up": registration.createdAt.toISOString(),
        ...(money
          ? {
              Paid: pounds(registration.money?.paid ?? 0),
              "Still to pay": pounds(registration.money?.outstanding ?? 0),
              "Refund due": pounds(registration.money?.refundDue ?? 0),
              Refunded: pounds(registration.money?.refunded ?? 0),
            }
          : {}),
      })),
    );
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${event.slug}-registrations.csv"`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
