import Link from "next/link";
import { notFound } from "next/navigation";
import { OccasionAdmin } from "@/components/occasion-admin";
import { ApiError } from "@/lib/api-guard";
import { occasionsAdmin } from "@/lib/occasions-guard";
import { occasionDetail } from "@/lib/occasions-query";

export const dynamic = "force-dynamic";

export default async function AdminOccasionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await occasionsAdmin()
    .then(() => occasionDetail(id))
    .catch((error) => {
      if (error instanceof ApiError) notFound();
      throw error;
    });
  return (
    <div className="space-y-4">
      <Link href="/admin/occasions" className="text-sm text-sec hover:text-ink">
        ← Baptisms, weddings and funerals
      </Link>
      <OccasionAdmin initial={data} />
    </div>
  );
}
