import Link from "next/link";
import { notFound } from "next/navigation";
import { TripForm } from "@/components/trip-form";
import { ApiError } from "@/lib/api-guard";
import { prisma } from "@/lib/db";
import { tripsAdmin } from "@/lib/trips-guard";

export const dynamic = "force-dynamic";

export default async function NewTripPage() {
  await tripsAdmin().catch((error) => {
    if (error instanceof ApiError) notFound();
    throw error;
  });
  const funds = await prisma.givingFund.findMany({ select: { id: true, name: true, restricted: true }, orderBy: { name: "asc" } });
  return (
    <div className="space-y-4">
      <Link href="/admin/trips" className="text-sm text-sec hover:text-ink">
        ← Youth trips
      </Link>
      <h1 className="text-2xl font-bold tracking-tight text-ink">New trip</h1>
      <TripForm funds={funds} />
    </div>
  );
}
