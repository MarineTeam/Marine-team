import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ConcernRecord } from "@/components/concern-record";
import { ApiError } from "@/lib/api-guard";
import { concernForLead } from "@/lib/concerns-query";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Safeguarding concern" };

export default async function SafeguardingConcernPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isPluginEnabled("safeguarding-concerns"))) notFound();
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=${encodeURIComponent(`/safeguarding/${id}`)}`);
  const concern = await concernForLead(id, user).catch((error) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-10">
      <Link href="/safeguarding" className="text-sm text-sec hover:text-ink">
        ← Safeguarding concerns
      </Link>
      <ConcernRecord initial={concern} />
    </div>
  );
}
