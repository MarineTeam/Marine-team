import Link from "next/link";
import { notFound } from "next/navigation";
import { HireAdmin } from "@/components/hire-admin";
import { ApiError } from "@/lib/api-guard";
import { hireAdmin } from "@/lib/hire-guard";
import { hireDetail } from "@/lib/hire-query";

export const dynamic = "force-dynamic";

export default async function AdminHireDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await hireAdmin()
    .then(() => hireDetail(id))
    .catch((error) => {
      if (error instanceof ApiError) notFound();
      throw error;
    });
  return (
    <div className="space-y-4">
      <Link href="/admin/hire" className="text-sm text-sec hover:text-ink">
        ← Hiring out the hall
      </Link>
      <HireAdmin initial={data} />
    </div>
  );
}
