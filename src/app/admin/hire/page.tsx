import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api-guard";
import { formatMoney } from "@/lib/giving";
import { STATUS_LABELS } from "@/lib/hire";
import { hireAdmin } from "@/lib/hire-guard";
import { hireList } from "@/lib/hire-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";

const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** Every hire, by where it's got to — and the two things that go missing: money and keys. */
export default async function AdminHirePage() {
  await hireAdmin().catch((error) => {
    if (error instanceof ApiError) notFound();
    throw error;
  });
  const [{ hires, depositsHeld, keysOverdue }, pluginOn] = await Promise.all([hireList(), isPluginEnabled("hall-hire")]);
  const groups = [
    { title: "Enquiries", folded: false, rows: hires.filter((hire) => hire.status === "ENQUIRY") },
    {
      title: "Confirmed",
      folded: false,
      rows: hires.filter((hire) => hire.status === "CONFIRMED" && (hire.next || hire.owed > 0 || hire.depositState === "HELD")).sort((a, b) => (a.next ?? "").localeCompare(b.next ?? "")),
    },
    { title: "Finished and settled", folded: true, rows: hires.filter((hire) => hire.status === "CONFIRMED" && !hire.next && hire.owed === 0 && hire.depositState !== "HELD") },
    { title: "Declined or cancelled", folded: true, rows: hires.filter((hire) => hire.status === "DECLINED" || hire.status === "CANCELLED") },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Hiring out the hall</h1>
          <p className="mt-1 text-sm text-sec">Enquiries, bookings, money and keys.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/hire/hirers" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover">
            Hirers and keys
          </Link>
          <Link href="/admin/hire/settings" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover">
            Rooms and prices
          </Link>
        </div>
      </div>
      {!pluginOn && (
        <p className="rounded-md border border-sep bg-chip px-3 py-2 text-sm text-sec">
          The public page at /hire is switched off. Set the rooms and prices, then switch it on under Plugins.
        </p>
      )}
      <div className="flex flex-wrap gap-3 text-sm">
        <span className="rounded-md bg-chip px-3 py-1.5 text-ink">Deposits held: {money(depositsHeld)}</span>
        {keysOverdue.length > 0 && (
          <Link href="/admin/hire/hirers" className="rounded-md bg-amber-500 px-3 py-1.5 font-medium text-white">
            {keysOverdue.length === 1 ? `${keysOverdue[0].label} is still with ${keysOverdue[0].holder}` : `${keysOverdue.length} keys still out after the last booking`}
          </Link>
        )}
      </div>
      {hires.length === 0 && <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">No enquiries yet.</p>}
      {groups
        .filter((group) => group.rows.length > 0)
        .map((group) => {
          const list = (
            <ul className="divide-y divide-sep rounded-lg border border-sep">
              {group.rows.map((hire) => (
                <li key={hire.id}>
                  <Link href={`/admin/hire/${hire.id}`} className="block px-4 py-3 hover:bg-hover">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                      {hire.organisation}
                      <span className="text-xs font-normal text-sec">{hire.room}</span>
                      {hire.owed > 0 && <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">{money(hire.owed)} owed</span>}
                      {hire.depositState === "HELD" && !hire.next && hire.status === "CONFIRMED" && (
                        <span className="rounded bg-chip px-1.5 py-0.5 text-[11px] font-semibold text-ink">Deposit to settle</span>
                      )}
                    </span>
                    <span className="block text-xs text-sec">
                      {hire.next ? `Next ${day(hire.next)}` : hire.first ? `From ${day(hire.first)}` : "No dates"}
                      {hire.sessions > 1 ? ` · ${hire.sessions} dates` : ""}
                      {hire.price !== null ? ` · ${money(hire.price)}` : ""}
                      {hire.invoice ? ` · ${hire.invoice}` : ""}
                      {group.title === "Declined or cancelled" ? ` · ${STATUS_LABELS[hire.status].toLowerCase()}` : ""}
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
