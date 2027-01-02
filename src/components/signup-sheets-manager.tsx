"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { dayLabel, sheetLine } from "@/lib/signups";

type SheetRow = {
  id: string;
  title: string;
  kind: "SHEET" | "MEAL_TRAIN";
  published: boolean;
  open: boolean;
  household: string | null;
  lastDay: string | null;
  slots: { places: number; taken: number }[];
};

/** The list of sheets, and starting a new one — or a meal train, when sent here from a follow-up. */
export function SignupSheetsManager({
  sheets,
  start,
}: {
  sheets: SheetRow[];
  start: { householdId: string; householdName: string; followUpId: string | null } | null;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(start ? `Meals for ${start.householdName}` : "");
  const [kind, setKind] = useState<"SHEET" | "MEAL_TRAIN">(start ? "MEAL_TRAIN" : "SHEET");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/signups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          kind,
          householdId: kind === "MEAL_TRAIN" ? start?.householdId : null,
          followUpId: kind === "MEAL_TRAIN" ? start?.followUpId : null,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn't start that sheet.");
      router.push(`/admin/signups/${body.sheet.id}`);
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't start that sheet.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={create} className="space-y-3 rounded-lg border border-sep p-4">
        {start && (
          <p className="text-sm text-sec">
            A meal train for <strong className="text-ink">{start.householdName}</strong>
            {start.followUpId ? ", started from a follow-up." : "."}
          </p>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-64 flex-1 text-sm">
            <span className="text-sec">New sheet</span>
            <input
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={kind === "MEAL_TRAIN" ? "Meals for the Bells" : "Harvest supper"}
              className="mt-1 w-full rounded-md border border-sep px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="text-sec">Kind</span>
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as "SHEET" | "MEAL_TRAIN")}
              className="mt-1 block rounded-md border border-sep px-3 py-2 text-sm"
            >
              <option value="SHEET">Sign-up sheet</option>
              <option value="MEAL_TRAIN">Meal train</option>
            </select>
          </label>
          <button type="submit" disabled={busy} className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60">
            {busy ? "…" : "Start"}
          </button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>

      {sheets.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">No sheets yet.</p>
      ) : (
        <ul className="divide-y divide-sep rounded-lg border border-sep">
          {sheets.map((sheet) => (
            <li key={sheet.id}>
              <Link href={`/admin/signups/${sheet.id}`} className="block px-4 py-3 hover:bg-hover">
                <span className="block text-sm font-medium text-ink">
                  {sheet.title}
                  {!sheet.published && <span className="ml-2 text-xs font-normal text-ter">draft</span>}
                  {sheet.published && !sheet.open && <span className="ml-2 text-xs font-normal text-ter">closed</span>}
                </span>
                <span className="block text-xs text-sec">
                  {[
                    sheet.kind === "MEAL_TRAIN" ? "Meal train" : null,
                    sheet.household,
                    sheetLine(sheet.slots),
                    sheet.lastDay ? `until ${dayLabel(sheet.lastDay, true)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
