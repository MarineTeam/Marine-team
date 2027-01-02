import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { CheckinKiosk } from "@/components/checkin-kiosk";
import { kioskEnabled } from "@/lib/checkin-kiosk-guard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Check-in", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false };

/**
 * The tablet by the door. Nobody signs in here: the tablet holds a secret of
 * its own, set up from a code made in admin, and the page asks the API
 * whether it has one.
 */
export default async function KioskPage() {
  if (!(await kioskEnabled())) notFound();
  return <CheckinKiosk />;
}
