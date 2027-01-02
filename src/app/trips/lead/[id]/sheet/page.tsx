import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { getBranding } from "@/lib/branding";
import { getCurrentUser } from "@/lib/current-user";
import { longDate } from "@/lib/trips";
import { tripAccess, tripPack } from "@/lib/trips-query";

export const dynamic = "force-dynamic";

/**
 * The emergency contact sheet, to print and carry: every child with their
 * medical details and who to ring, and the leaders' numbers. The paper copy
 * for when every phone on the trip is flat.
 */
export default async function TripSheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=/trips/lead/${id}/sheet`);
  const access = await tripAccess(user, id);
  if (access !== "manage" && access !== "lead") notFound();
  const [pack, branding] = await Promise.all([tripPack(id), getBranding()]);

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div className="no-print flex items-center justify-between">
        <Link href={`/trips/lead/${id}`} className="text-sm text-sec hover:text-ink">
          ← The register
        </Link>
        <PrintButton />
      </div>
      <article className="space-y-5 rounded-lg border border-sep bg-white px-8 py-8 text-sm text-zinc-900">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-300 pb-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">{branding.name} · emergency contacts · confidential</p>
            <h1 className="text-xl font-semibold">{pack.trip.title}</h1>
            <p className="text-zinc-600">{pack.trip.when}</p>
            {pack.trip.venue && (
              <p className="text-zinc-600">
                {pack.trip.venue}
                {pack.trip.address ? `, ${pack.trip.address}` : ""}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase text-zinc-500">Leaders</p>
            {pack.leaders.map((leader) => (
              <p key={leader.name}>
                {leader.name}
                {leader.phone ? ` · ${leader.phone}` : ""}
              </p>
            ))}
          </div>
        </header>

        {pack.trip.wiped ? (
          <p className="text-zinc-600">The children&apos;s medical and contact details were deleted after the trip.</p>
        ) : (
          <table className="w-full border-collapse text-left align-top">
            <thead>
              <tr className="border-b border-zinc-300 text-xs text-zinc-500">
                <th className="py-1 pr-3 font-medium">Child</th>
                <th className="py-1 pr-3 font-medium">Health</th>
                <th className="py-1 font-medium">Who to ring</th>
              </tr>
            </thead>
            <tbody>
              {pack.children.map((child) => (
                <tr key={child.id} className="break-inside-avoid border-b border-zinc-200 align-top">
                  <td className="py-2 pr-3">
                    <p className="font-semibold">{child.name}</p>
                    {child.dateOfBirth && <p className="text-xs text-zinc-600">Born {longDate(child.dateOfBirth)}{child.age !== null ? ` (${child.age})` : ""}</p>}
                    {!child.photoConsent && <p className="text-xs font-semibold">No photos</p>}
                  </td>
                  <td className="py-2 pr-3 text-xs">
                    {child.details?.allergies && <p className="font-semibold">Allergies: {child.details.allergies}</p>}
                    {child.details?.medical && <p>Conditions: {child.details.medical}</p>}
                    {child.details?.medication && <p>Medication: {child.details.medication}</p>}
                    {child.details?.dietary && <p>Diet: {child.details.dietary}</p>}
                    {child.details?.doctor && <p>Doctor: {child.details.doctor}</p>}
                    {child.note && <p className="italic">{child.note}</p>}
                    {!child.details?.allergies && !child.details?.medical && !child.details?.medication && !child.details?.dietary && <p className="text-zinc-500">Nothing given</p>}
                  </td>
                  <td className="py-2 text-xs">
                    <p>
                      {child.parentName}
                      {child.parentPhone ? ` · ${child.parentPhone}` : ""}
                    </p>
                    {child.details?.contacts.map((contact) => (
                      <p key={contact.phone}>
                        {contact.name}
                        {contact.relation ? ` (${contact.relation})` : ""} · {contact.phone}
                      </p>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-xs text-zinc-500">
          Printed for the trip. Keep it with a leader, and shred it afterwards — the copy online is deleted on {longDate(pack.trip.keepUntil)}.
        </p>
      </article>
    </div>
  );
}
