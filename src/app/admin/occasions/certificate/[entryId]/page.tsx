import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { ApiError } from "@/lib/api-guard";
import { getBranding } from "@/lib/branding";
import { occasionsAdmin } from "@/lib/occasions-guard";
import { entryForCertificate } from "@/lib/occasions-query";
import { certificateText } from "@/lib/occasions";

export const dynamic = "force-dynamic";

/** A certificate for one register entry, to print and sign. */
export default async function CertificatePage({ params }: { params: Promise<{ entryId: string }> }) {
  const { entryId } = await params;
  const entry = await occasionsAdmin()
    .then(() => entryForCertificate(entryId))
    .catch((error) => {
      if (error instanceof ApiError) notFound();
      throw error;
    });
  const branding = await getBranding();
  const text = certificateText(entry.kind, entry, branding.name);

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between">
        <Link href={`/admin/occasions/registers?kind=${entry.kind.toLowerCase()}`} className="text-sm text-sec hover:text-ink">
          ← The register
        </Link>
        <PrintButton />
      </div>
      <article className="mx-auto max-w-2xl rounded-lg border-4 border-double border-sep bg-white px-10 py-14 text-center text-zinc-900 print:border-zinc-400">
        <p className="text-sm tracking-[0.2em] text-zinc-500 uppercase">{branding.name}</p>
        <h1 className="mt-6 font-serif text-4xl">{text.title}</h1>
        <p className="mx-auto mt-10 max-w-md font-serif text-xl leading-relaxed">{text.body}</p>
        <p className="mt-6 text-sm text-zinc-600">The minister was {entry.officiant}.</p>
        <div className="mx-auto mt-16 grid max-w-md grid-cols-2 gap-10 text-left text-xs text-zinc-500">
          <div className="border-t border-zinc-400 pt-1">Signed</div>
          <div className="border-t border-zinc-400 pt-1">Date</div>
        </div>
        <p className="mt-12 text-xs text-zinc-500">{text.reference}.</p>
        {text.footnote && <p className="mt-2 text-xs text-zinc-500">{text.footnote}</p>}
      </article>
    </div>
  );
}
