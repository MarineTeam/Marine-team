import { notFound } from "next/navigation";
import { TripAdmin } from "@/components/trip-admin";
import { ApiError } from "@/lib/api-guard";
import { tripsAdmin } from "@/lib/trips-guard";
import { tripDetail } from "@/lib/trips-query";

export const dynamic = "force-dynamic";

export default async function AdminTripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await tripsAdmin()
    .then(() => tripDetail(id))
    .catch((error) => {
      if (error instanceof ApiError) notFound();
      throw error;
    });
  return <TripAdmin initial={detail} />;
}
