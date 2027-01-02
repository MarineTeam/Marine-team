import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ApiError } from "@/lib/api-guard";
import { ABOUT_LABELS, STATUS_LABELS } from "@/lib/concerns";
import { listForLead } from "@/lib/concerns-query";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Safeguarding concerns" };

/** The concerns a safeguarding lead can read. Anybody else gets a 404, as if there were no such page. */
export default async function SafeguardingConcernsPage() {
  if (!(await isPluginEnabled("safeguarding-concerns"))) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/safeguarding");
  const concerns = await listForLead(user).catch((error) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  const open = concerns.filter((concern) => concern.status !== "CLOSED" || concern.reviewDue);
  const closed = concerns.filter((concern) => concern.status === "CLOSED" && !concern.reviewDue);
  const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  const list = (rows: typeof concerns) => (
    <ul className="divide-y divide-sep rounded-lg border border-sep">
      {rows.map((concern) => (
        <li key={concern.id}>
          <Link href={`/safeguarding/${concern.id}`} className="block px-4 py-3 hover:bg-hover">
            <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
              {concern.reference}
              {concern.unread && <span className="rounded bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-white">Not read</span>}
              {concern.immediateDanger && <span className="rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">Danger now</span>}
              {concern.aboutWorker && <span className="rounded bg-chip px-1.5 py-0.5 text-[11px] font-semibold text-ink">About a worker</span>}
              {concern.reviewDue && <span className="rounded bg-chip px-1.5 py-0.5 text-[11px] font-semibold text-ink">Due for review</span>}
            </span>
            <span className="block text-xs text-sec">
              {[ABOUT_LABELS[concern.about], concern.subjectName, STATUS_LABELS[concern.status], `Raised ${when(concern.raisedAt)}`]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Safeguarding concerns</h1>
        <p className="mt-1 text-sm text-sec">Only the safeguarding leads can see this page. Each time one of you opens a concern, it&apos;s recorded on it.</p>
      </div>
      {concerns.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">No concerns have been raised.</p>
      ) : (
        <>
          {open.length > 0 ? list(open) : <p className="text-sm text-sec">Nothing open.</p>}
          {closed.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm text-sec">Closed ({closed.length})</summary>
              <div className="mt-2">{list(closed)}</div>
            </details>
          )}
        </>
      )}
    </div>
  );
}
