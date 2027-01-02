"use client";

import { useState } from "react";
import { DISPOSAL_LABELS, REGISTER_NAMES, type OccasionKind } from "@/lib/occasions";

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";

type Draft = { on: string; name: string; officiant: string; details: Record<string, unknown> };

/**
 * Making a register entry — from a service, or copied in from a paper book.
 * It can't be changed once made, and the form says so before it's sent.
 */
export function RegisterEntryForm({
  kind,
  draft,
  occasionId,
  onMade,
}: {
  kind: OccasionKind;
  draft: Draft;
  occasionId: string | null;
  onMade: (made: { id: string; number: number }) => void;
}) {
  const [entry, setEntry] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const details = entry.details as Record<string, string | number | null>;
  const setDetail = (key: string, value: string | number | null) => setEntry((current) => ({ ...current, details: { ...current.details, [key]: value } }));
  const text = (key: string) => (details[key] ?? "") as string;
  const orNull = (value: string) => (value.trim() ? value : null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!window.confirm(`Enter this in the ${REGISTER_NAMES[kind].toLowerCase()}? An entry can't be changed afterwards — only noted in the margin.`)) return;
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/admin/occasions/registers/${kind.toLowerCase()}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...entry, occasionId }),
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error === "Invalid request" ? "Something in the entry isn't right." : (json.error ?? "That didn't save."));
      return;
    }
    onMade(json);
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-sec">Date of the service</span>
          <input type="date" required value={entry.on} onChange={(event) => setEntry({ ...entry, on: event.target.value })} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Minister who took it</span>
          <input required value={entry.officiant} onChange={(event) => setEntry({ ...entry, officiant: event.target.value })} className={field} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">{kind === "BAPTISM" ? "Name of the person baptised" : kind === "WEDDING" ? "The couple, as they'll appear" : "Name of the person who died"}</span>
          <input required value={entry.name} onChange={(event) => setEntry({ ...entry, name: event.target.value })} className={field} />
        </label>
        {kind === "BAPTISM" && (
          <>
            <label className="block text-sm">
              <span className="text-sec">Date of birth</span>
              <input type="date" value={text("dateOfBirth")} onChange={(event) => setDetail("dateOfBirth", orNull(event.target.value))} className={field} />
            </label>
            <label className="block text-sm">
              <span className="text-sec">Parents</span>
              <input required value={text("parents")} onChange={(event) => setDetail("parents", event.target.value)} placeholder="Or “Adult baptism”" className={field} />
            </label>
            <label className="block text-sm">
              <span className="text-sec">Godparents</span>
              <input value={text("godparents")} onChange={(event) => setDetail("godparents", orNull(event.target.value))} className={field} />
            </label>
            <label className="block text-sm">
              <span className="text-sec">Address</span>
              <input value={text("address")} onChange={(event) => setDetail("address", orNull(event.target.value))} className={field} />
            </label>
          </>
        )}
        {kind === "WEDDING" && (
          <>
            <label className="block text-sm">
              <span className="text-sec">One of the couple</span>
              <input required value={text("partyA")} onChange={(event) => setDetail("partyA", event.target.value)} className={field} />
            </label>
            <label className="block text-sm">
              <span className="text-sec">The other</span>
              <input required value={text("partyB")} onChange={(event) => setDetail("partyB", event.target.value)} className={field} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-sec">Witnesses</span>
              <input value={text("witnesses")} onChange={(event) => setDetail("witnesses", orNull(event.target.value))} className={field} />
            </label>
          </>
        )}
        {kind === "FUNERAL" && (
          <>
            <label className="block text-sm">
              <span className="text-sec">Date of death</span>
              <input type="date" value={text("dateOfDeath")} onChange={(event) => setDetail("dateOfDeath", orNull(event.target.value))} className={field} />
            </label>
            <label className="block text-sm">
              <span className="text-sec">Age</span>
              <input
                type="number"
                min={0}
                max={130}
                value={details.age ?? ""}
                onChange={(event) => setDetail("age", event.target.value === "" ? null : Number(event.target.value))}
                className={field}
              />
            </label>
            <label className="block text-sm">
              <span className="text-sec">Burial or cremation</span>
              <select value={text("disposal")} onChange={(event) => setDetail("disposal", orNull(event.target.value))} className={field}>
                <option value="">—</option>
                {Object.entries(DISPOSAL_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-sec">Resting place</span>
              <input value={text("restingPlace")} onChange={(event) => setDetail("restingPlace", orNull(event.target.value))} placeholder="The churchyard, plot 14" className={field} />
            </label>
          </>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
        Enter in the register
      </button>
    </form>
  );
}
