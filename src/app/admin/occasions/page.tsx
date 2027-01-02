import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api-guard";
import { occasionsAdmin } from "@/lib/occasions-guard";
import { occasionList } from "@/lib/occasions-query";
import { formatPounds, KIND_LABELS, STATUS_LABELS, whenLine } from "@/lib/occasions";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";

/** Every request, by where it has got to: new enquiries first, then what's coming up. */
export default async function AdminOccasionsPage() {
  await occasionsAdmin().catch((error) => {
    if (error instanceof ApiError) notFound();
    throw error;
  });
  const [all, pluginOn] = await Promise.all([occasionList(), isPluginEnabled("occasions")]);
  const groups = [
    { title: "New enquiries", folded: false, rows: all.filter((row) => row.status === "ENQUIRY") },
    {
      title: "Booked",
      folded: false,
      rows: all.filter((row) => row.status === "BOOKED").sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? "")),
    },
    // What's over is there when wanted, and out of the way when not.
    { title: "Done", folded: true, rows: all.filter((row) => row.status === "DONE").sort((a, b) => (b.startsAt ?? "").localeCompare(a.startsAt ?? "")) },
    { title: "Declined or withdrawn", folded: true, rows: all.filter((row) => row.status === "DECLINED" || row.status === "WITHDRAWN") },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Baptisms, weddings and funerals</h1>
          <p className="mt-1 text-sm text-sec">From the enquiry to the register.</p>
        </div>
        <Link href="/admin/occasions/registers" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover">
          The registers
        </Link>
      </div>
      {!pluginOn && (
        <p className="rounded-md border border-sep bg-chip px-3 py-2 text-sm text-sec">
          The enquiry form at /occasions is switched off. Switch it on under Plugins when you&apos;re ready; the registers work either way.
        </p>
      )}
      {all.length === 0 && <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">No enquiries yet.</p>}
      {groups
        .filter((group) => group.rows.length > 0)
        .map((group) => {
          const list = (
            <ul className="divide-y divide-sep rounded-lg border border-sep">
              {group.rows.map((row) => (
                <li key={row.id}>
                  <Link href={`/admin/occasions/${row.id}`} className="block px-4 py-3 hover:bg-hover">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                      {row.names}
                      <span className="rounded bg-chip px-1.5 py-0.5 text-[11px] font-semibold text-ink">{KIND_LABELS[row.kind]}</span>
                      {row.owed > 0 && <span className="text-xs font-normal text-sec">{formatPounds(row.owed)} to pay</span>}
                      {row.status === "DONE" && row.entry === null && (
                        <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">Not in the register</span>
                      )}
                    </span>
                    <span className="block text-xs text-sec">
                      {row.startsAt ? whenLine(new Date(row.startsAt)) : `Asked ${new Date(row.askedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
                      {row.minister ? ` · ${row.minister}` : ""}
                      {` · ${row.contactName}`}
                      {row.status === "DECLINED" || row.status === "WITHDRAWN" ? ` · ${STATUS_LABELS[row.status].toLowerCase()}` : ""}
                      {row.entry !== null ? ` · entry ${row.entry}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          );
          return group.folded ? (
            <details key={group.title}>
              <summary className="cursor-pointer text-sm font-semibold text-ink">
                {group.title} ({group.rows.length})
              </summary>
              <div className="mt-2">{list}</div>
            </details>
          ) : (
            <section key={group.title} className="space-y-2">
              <h2 className="text-sm font-semibold text-ink">
                {group.title} ({group.rows.length})
              </h2>
              {list}
            </section>
          );
        })}
    </div>
  );
}
