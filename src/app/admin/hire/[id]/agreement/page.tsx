import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { ApiError } from "@/lib/api-guard";
import { getBranding } from "@/lib/branding";
import { formatMoney } from "@/lib/giving";
import { hireAdmin } from "@/lib/hire-guard";
import { hirePaper } from "@/lib/hire-query";

export const dynamic = "force-dynamic";

const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");

/** The hire agreement for one hire, with its details filled in, to print and sign. */
export default async function HireAgreementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const paper = await hireAdmin()
    .then(() => hirePaper(id))
    .catch((error) => {
      if (error instanceof ApiError) notFound();
      throw error;
    });
  const branding = await getBranding();

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between">
        <Link href={`/admin/hire/${id}`} className="text-sm text-sec hover:text-ink">
          ← The hire
        </Link>
        <PrintButton />
      </div>
      <article className="mx-auto max-w-2xl space-y-5 rounded-lg border border-sep bg-white px-10 py-10 text-sm text-zinc-900">
        <div>
          <p className="text-xl font-semibold">Hire agreement</p>
          <p className="text-zinc-500">
            {branding.name} · {paper.room}
          </p>
        </div>
        <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-1">
          <dt className="text-zinc-500">Hirer</dt>
          <dd>{paper.organisation}</dd>
          <dt className="text-zinc-500">Contact</dt>
          <dd>
            {paper.contactName}, {paper.contactEmail}
            {paper.contactPhone ? `, ${paper.contactPhone}` : ""}
          </dd>
          <dt className="text-zinc-500">For</dt>
          <dd>
            {paper.purpose}
            {paper.expected ? `, about ${paper.expected} people` : ""}
          </dd>
          <dt className="text-zinc-500">Price</dt>
          <dd>{paper.rate === null ? "To be confirmed" : `${money(paper.rate)} an hour`}</dd>
          {paper.deposit > 0 && (
            <>
              <dt className="text-zinc-500">Deposit</dt>
              <dd>{money(paper.deposit)}, returned after the hire if all is well</dd>
            </>
          )}
        </dl>
        <div>
          <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">Dates</p>
          <ul>
            {paper.sessions.map((session) => (
              <li key={session.line}>{session.line}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">Terms</p>
          {paper.agreement.trim() ? <p className="whitespace-pre-line">{paper.agreement}</p> : <p className="text-zinc-500">No agreement has been written yet (Rooms and prices).</p>}
        </div>
        <p className="text-zinc-500">
          Read and agreed online on {new Date(paper.agreedTermsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.
        </p>
        <div className="grid grid-cols-2 gap-10 pt-10 text-xs text-zinc-500">
          <div className="border-t border-zinc-400 pt-1">Signed for the hirer</div>
          <div className="border-t border-zinc-400 pt-1">Signed for {branding.name}</div>
        </div>
      </article>
    </div>
  );
}
