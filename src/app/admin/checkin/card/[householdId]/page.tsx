import Link from "next/link";
import { notFound } from "next/navigation";
import { FamilyCode } from "@/components/family-code";
import { ApiError } from "@/lib/api-guard";
import { getBranding } from "@/lib/branding";
import { kioskAdmin } from "@/lib/checkin-kiosk-guard";
import { deskFamilyCard } from "@/lib/checkin-kiosk-query";

export const dynamic = "force-dynamic";

async function load(householdId: string) {
  try {
    await kioskAdmin();
    return await deskFamilyCard(householdId);
  } catch (error) {
    if (error instanceof ApiError) notFound();
    throw error;
  }
}

/** A family's check-in card, printed at the desk for a family without the app. */
export default async function FamilyCardPage({ params }: { params: Promise<{ householdId: string }> }) {
  const [card, branding] = await Promise.all([load((await params).householdId), getBranding()]);
  return (
    <div className="space-y-2">
      <Link href="/admin/checkin/kiosks" className="no-print text-sm text-sec hover:text-ink">
        ← Tablets at the door
      </Link>
      <h1 className="no-print text-lg font-semibold text-ink">Check-in card: {card.household}</h1>
      <p className="no-print text-sm text-sec">
        Print it, cut it out and give it to the family. Scanning it at the tablet finds them and
        nothing else.
      </p>
      <FamilyCode initial={card} church={branding.name} desk />
    </div>
  );
}
