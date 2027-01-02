import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SignupSheetEditor } from "@/components/signup-sheet-editor";
import { getCurrentUser } from "@/lib/current-user";
import { hasCapability } from "@/lib/permissions";
import { householdAddress, sheetForAdmin } from "@/lib/signups-query";

export const dynamic = "force-dynamic";

export default async function AdminSignupSheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=/admin/signups/${id}`);
  if (!(await hasCapability(user, "manage_signups"))) {
    return <p className="text-sm text-sec">You don&apos;t have access to this.</p>;
  }
  const sheet = await sheetForAdmin(id);
  if (!sheet) notFound();
  // The household record's address is offered for copying only to whoever may
  // already read it — the people list's keepers. See lib/households.ts.
  const address =
    sheet.household && (await hasCapability(user, "manage_people")) ? await householdAddress(sheet.household.id) : null;

  return (
    <div className="space-y-4">
      <Link href="/admin/signups" className="text-sm text-sec hover:text-ink">
        ← Sign-up sheets
      </Link>
      <SignupSheetEditor sheet={sheet} householdAddress={address} />
    </div>
  );
}
