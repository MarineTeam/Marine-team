import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { ApiError } from "@/lib/api-guard";
import { getBranding } from "@/lib/branding";
import { formatIsoDate } from "@/lib/dates";
import { formatMoney } from "@/lib/giving";
import { hireAdmin } from "@/lib/hire-guard";
import { hirePaper } from "@/lib/hire-query";

export const dynamic = "force-dynamic";

const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");
const day = (iso: string) => formatIsoDate(iso, { weekday: false, year: true });

/** The invoice, to print or save as a PDF. */
export default async function HireInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const paper = await hireAdmin()
    .then(() => hirePaper(id))
    .catch((error) => {
      if (error instanceof ApiError) notFound();
      throw error;
    });
  if (!paper.invoice) notFound();
  const branding = await getBranding();

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between">
        <Link href={`/admin/hire/${id}`} className="text-sm text-sec hover:text-ink">
          ← The hire
        </Link>
        <PrintButton />
      </div>
      <article className="mx-auto max-w-2xl space-y-6 rounded-lg border border-sep bg-white px-10 py-10 text-sm text-zinc-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xl font-semibold">{branding.name}</p>
            <p className="text-zinc-500">Room hire</p>
          </div>
          <div className="text-right">
            <p className="text-xl font-semibold">Invoice</p>
            <p>{paper.invoice}</p>
            <p className="text-zinc-500">{day(paper.invoicedOn!)}</p>
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">To</p>
          <p>{paper.organisation}</p>
          <p>{paper.contactName}</p>
          <p>{paper.contactEmail}</p>
        </div>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-zinc-300 text-left text-xs text-zinc-500">
              <th className="py-1 font-medium">{paper.room}</th>
              <th className="py-1 text-right font-medium">Time</th>
            </tr>
          </thead>
          <tbody>
            {paper.sessions.map((session) => (
              <tr key={session.line} className="border-b border-zinc-100">
                <td className="py-1">{session.line}</td>
                <td className="py-1 text-right">{session.duration}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="pt-3">
                {paper.duration} at {money(paper.rate!)} an hour
              </td>
              <td className="pt-3 text-right text-base font-semibold">{money(paper.invoiceAmount!)}</td>
            </tr>
          </tfoot>
        </table>
        {paper.paidOn ? (
          <p className="font-medium">Paid {day(paper.paidOn)}. Thank you.</p>
        ) : (
          paper.paymentDetails && (
            <div>
              <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">To pay</p>
              <p className="whitespace-pre-line">{paper.paymentDetails}</p>
              <p className="mt-2">Please give {paper.invoice} as the reference.</p>
            </div>
          )
        )}
        {paper.deposit > 0 && <p className="text-zinc-500">The deposit of {money(paper.deposit)} is separate, and returned after the hire if all is well.</p>}
      </article>
    </div>
  );
}
