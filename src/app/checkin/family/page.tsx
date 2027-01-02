import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { FamilyCode } from "@/components/family-code";
import { getBranding } from "@/lib/branding";
import { kioskEnabled } from "@/lib/checkin-kiosk-guard";
import { myFamilyCode } from "@/lib/checkin-kiosk-query";
import { getCurrentUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Family check-in code", robots: { index: false, follow: false } };

/** A parent's QR code for the tablet at the door. */
export default async function FamilyCodePage() {
  if (!(await kioskEnabled())) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/checkin/family");
  const [card, branding] = await Promise.all([myFamilyCode(user), getBranding()]);

  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <h1 className="no-print text-2xl font-semibold text-ink">Family check-in code</h1>
      {card ? (
        <FamilyCode initial={card} church={branding.name} />
      ) : (
        <p className="mt-4 text-sec">
          You aren&apos;t down as a parent or carer in a household on the church&apos;s records, so
          there&apos;s no code to show. The check-in desk can add your family — or check you in by
          name.
        </p>
      )}
    </div>
  );
}
