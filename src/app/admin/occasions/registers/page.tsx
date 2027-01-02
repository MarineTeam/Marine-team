import Link from "next/link";
import { notFound } from "next/navigation";
import { RegisterBook } from "@/components/register-book";
import { ApiError } from "@/lib/api-guard";
import { occasionsAdmin } from "@/lib/occasions-guard";
import { register } from "@/lib/occasions-query";
import { REGISTER_NAMES, type OccasionKind } from "@/lib/occasions";

export const dynamic = "force-dynamic";

const KINDS: OccasionKind[] = ["BAPTISM", "WEDDING", "FUNERAL"];

/** The church's registers, one at a time. */
export default async function RegistersPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await occasionsAdmin().catch((error) => {
    if (error instanceof ApiError) notFound();
    throw error;
  });
  const asked = ((await searchParams).kind ?? "baptism").toUpperCase();
  const kind = (KINDS as string[]).includes(asked) ? (asked as OccasionKind) : "BAPTISM";
  const data = await register(kind);

  return (
    <div className="space-y-4">
      <Link href="/admin/occasions" className="no-print text-sm text-sec hover:text-ink">
        ← Baptisms, weddings and funerals
      </Link>
      <div className="no-print flex flex-wrap gap-2" role="tablist">
        {KINDS.map((option) => (
          <Link
            key={option}
            href={`/admin/occasions/registers?kind=${option.toLowerCase()}`}
            role="tab"
            aria-selected={option === kind}
            className={`rounded-md border px-3 py-1.5 text-sm ${option === kind ? "border-accent bg-chip text-ink" : "border-sep text-sec hover:bg-hover"}`}
          >
            {REGISTER_NAMES[option]}
          </Link>
        ))}
      </div>
      <RegisterBook key={kind} initial={data} />
    </div>
  );
}
