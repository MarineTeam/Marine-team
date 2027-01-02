import Link from "next/link";
import { notFound } from "next/navigation";
import { KioskAdmin } from "@/components/kiosk-admin";
import { ApiError } from "@/lib/api-guard";
import { kioskAdmin } from "@/lib/checkin-kiosk-guard";
import { listKiosks } from "@/lib/checkin-kiosk-query";

export const dynamic = "force-dynamic";

/** The tablets families check in on, and cards for families without the app. */
export default async function KiosksPage() {
  try {
    await kioskAdmin();
  } catch (error) {
    if (error instanceof ApiError) notFound();
    throw error;
  }
  const kiosks = await listKiosks();
  return (
    <div className="space-y-4">
      <div>
        <Link href="/admin/checkin" className="text-sm text-sec hover:text-ink">
          ← Check-in
        </Link>
        <h1 className="mt-1 text-lg font-semibold text-ink">Tablets at the door</h1>
        <p className="mt-1 text-sm text-sec">
          Families check their own children in on a tablet, by a QR code or their phone number, and a
          label printer beside it prints a name label for each child and a collection slip. Children
          go into today&apos;s open rooms under the desk&apos;s own rules, and collecting them is
          still done at the desk.
        </p>
      </div>
      <KioskAdmin initial={kiosks} />
    </div>
  );
}
