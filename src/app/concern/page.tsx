import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ConcernForm } from "@/components/concern-form";
import { getCurrentUser } from "@/lib/current-user";
import { myConcerns, raisePage } from "@/lib/concerns-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Raise a concern" };

/** Raising a worry about a child or an adult with the safeguarding leads. */
export default async function ConcernPage() {
  if (!(await isPluginEnabled("safeguarding-concerns"))) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/concern");
  const [page, mine] = await Promise.all([raisePage(), myConcerns(user.id)]);

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Raise a concern</h1>
        <p className="mt-1 text-sm text-sec">
          If you&apos;re worried about a child or an adult — something you saw, something you were told, or a feeling you can&apos;t
          shake — tell the safeguarding lead here. You don&apos;t have to be sure. Only the people you send it to can read it.
        </p>
      </div>
      <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
        <strong>If somebody is in danger right now, call the emergency services first.</strong> Then tell the safeguarding lead.
      </p>
      <ConcernForm leads={page.leads} outsideContact={page.outsideContact} mine={mine} />
    </div>
  );
}
