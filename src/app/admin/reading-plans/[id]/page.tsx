import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ReadingPlanEditor } from "@/components/reading-plan-editor";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/db";
import { hasCapability } from "@/lib/permissions";
import { planForEditor } from "@/lib/reading-plans-query";

export const dynamic = "force-dynamic";

export default async function AdminReadingPlanPage(props: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/reading-plans");
  if (!(await hasCapability(user, "manage_reading_plans"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const { id } = await props.params;
  const [plan, series] = await Promise.all([
    planForEditor(id),
    prisma.series.findMany({
      where: { deletedAt: null },
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
  ]);
  if (!plan) notFound();

  return (
    <div className="space-y-4">
      <p className="text-sm">
        <Link href="/admin/reading-plans" className="text-accent hover:underline">
          ← Reading plans
        </Link>
      </p>
      <h1 className="text-lg font-semibold text-ink">{plan.title}</h1>
      <ReadingPlanEditor plan={plan} series={series} />
    </div>
  );
}
