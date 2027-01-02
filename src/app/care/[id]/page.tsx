import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CareCaseView } from "@/components/care-case";
import { ApiError } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { todayIso } from "@/lib/dates";
import { careCase, careRole } from "@/lib/pastoral-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Care list" };

export default async function CareCasePage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isPluginEnabled("pastoral-care"))) notFound();
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=${encodeURIComponent(`/care/${id}`)}`);
  const role = await careRole(user);
  if (!role) notFound();
  const data = await careCase(id, role).catch((error) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-10">
      <Link href="/care" className="text-sm text-sec hover:text-ink">
        ← Care list
      </Link>
      <CareCaseView initial={data} today={todayIso()} me={user.id} />
    </div>
  );
}
