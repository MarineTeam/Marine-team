import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CallScreen } from "@/components/checkin-call-screen";
import { ApiError } from "@/lib/api-guard";
import { callsEnabled, ensureScreenViewer } from "@/lib/checkin-calls-guard";
import { getBranding } from "@/lib/branding";
import { getCurrentUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Calls", robots: { index: false, follow: false } };

/**
 * The screen in church: a code and a room for each open call, big enough to
 * read from the back. Put up by whoever works the desk or runs the service.
 */
export default async function CallScreenPage() {
  if (!(await callsEnabled())) notFound();
  if (!(await getCurrentUser())) redirect("/auth/login?returnTo=/checkin/screen");
  await ensureScreenViewer().catch((error) => {
    if (error instanceof ApiError) notFound();
    throw error;
  });
  const branding = await getBranding();
  return <CallScreen church={branding.name} />;
}
