import { redirect } from "next/navigation";
import { RetentionManager } from "@/components/retention-manager";
import { getCurrentUser } from "@/lib/current-user";

/**
 * How long the church keeps each kind of personal record. Admins only.
 */
export const dynamic = "force-dynamic";

export default async function AdminRetentionPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/retention");
  if (user.role !== "ADMIN") return <p className="text-sm text-zinc-500">You don&apos;t have access to this.</p>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Data retention</h1>
        <p className="mt-1 text-sm text-sec">
          How long each kind of personal record is kept. Data protection law expects personal data not to be kept
          longer than it&apos;s needed — and until somebody chooses a period here, everything is kept. Records past
          their period are deleted overnight; only finished ones, never anything still in use.
        </p>
      </div>
      <RetentionManager />
    </div>
  );
}
