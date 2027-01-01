import { redirect } from "next/navigation";
import { ImportManager } from "@/components/import-manager";
import { getCurrentUser } from "@/lib/current-user";
import { importableKinds } from "@/lib/csv-import-query";

/**
 * Bringing people, gifts and the membership roll in from a spreadsheet —
 * each kind open to whoever keeps those records.
 */
export const dynamic = "force-dynamic";

export default async function AdminImportPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/admin/import");
  if ((await importableKinds(user)).length === 0) {
    return <p className="text-sm text-zinc-500">You don&apos;t have access to this.</p>;
  }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Import</h1>
        <p className="mt-1 text-sm text-sec">
          Bring records in from another system or a spreadsheet. An import only ever adds — anything already here is
          left exactly as it is — and you see what every row will do before anything happens.
        </p>
      </div>
      <ImportManager />
    </div>
  );
}
