import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HirePublic } from "@/components/hire-public";
import { todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { weekStart } from "@/lib/hire";
import { availability, hireRooms } from "@/lib/hire-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hire our rooms" };

/** For outside groups: what's offered, when it's free, and asking. Nobody's bookings are named. */
export default async function HirePage() {
  if (!(await isPluginEnabled("hall-hire"))) notFound();
  const from = weekStart(todayIso());
  const [rooms, busy, settings] = await Promise.all([hireRooms(), availability(from), prisma.hireSettings.findUnique({ where: { id: "hire" } })]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Hire our rooms</h1>
        <p className="mt-1 text-sm text-sec">
          Our rooms are available to local groups, clubs, classes and families. See when they&apos;re free, then ask — we&apos;ll confirm the dates and
          the price before anything is booked.
        </p>
      </div>
      {rooms.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">No rooms are offered for hire just now.</p>
      ) : (
        <HirePublic rooms={rooms} initialFrom={from} initialBusy={busy} agreement={settings?.agreement ?? ""} />
      )}
    </div>
  );
}
