import Link from "next/link";
import { notFound } from "next/navigation";
import { HirersAndKeys } from "@/components/hirers-and-keys";
import { ApiError } from "@/lib/api-guard";
import { hireAdmin } from "@/lib/hire-guard";
import { hirerList, keyList } from "@/lib/hire-query";

export const dynamic = "force-dynamic";

export default async function HirersPage() {
  const [hirers, keys] = await hireAdmin()
    .then(() => Promise.all([hirerList(), keyList()]))
    .catch((error) => {
      if (error instanceof ApiError) notFound();
      throw error;
    });
  return (
    <div className="space-y-4">
      <Link href="/admin/hire" className="text-sm text-sec hover:text-ink">
        ← Hiring out the hall
      </Link>
      <h1 className="text-lg font-semibold text-ink">Hirers and keys</h1>
      <HirersAndKeys initialHirers={hirers} initialKeys={keys} />
    </div>
  );
}
