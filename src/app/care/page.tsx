import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CareList } from "@/components/care-list";
import { getCurrentUser } from "@/lib/current-user";
import { todayIso } from "@/lib/dates";
import { careList, careRole } from "@/lib/pastoral-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Care list" };

/** The care list: for the care team, and nobody else — anybody else gets a 404. */
export default async function CarePage() {
  if (!(await isPluginEnabled("pastoral-care"))) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/care");
  const role = await careRole(user);
  if (!role) notFound();
  const data = await careList(user, role);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Care list</h1>
        <p className="mt-1 text-sm text-sec">Who the church is looking after, who needs a visit next, and whose turn it is.</p>
      </div>
      {role === "team" && user.role === "ADMIN" && (
        <p className="rounded-md border border-sep bg-chip px-3 py-2 text-sm text-sec">
          Putting people on the list and reading the pastoral notes takes the “Lead pastoral care” grant, which being an admin doesn&apos;t
          give. Give it to whoever leads pastoral care under Permissions.
        </p>
      )}
      <CareList initial={data} today={todayIso()} />
    </div>
  );
}
