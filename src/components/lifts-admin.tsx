"use client";

import { useState } from "react";
import { CLEARANCE_KINDS, kindLabel } from "@/lib/clearance";
import type { liftsForAdmin } from "@/lib/lifts-query";

type Data = Awaited<ReturnType<typeof liftsForAdmin>>;

async function save(body: unknown): Promise<Data> {
  const response = await fetch("/api/admin/lifts", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? "That didn't work. Try again.");
  return json;
}

const input = "w-full rounded-md border border-sep bg-transparent px-3 py-1.5 text-sm text-ink";
const heading = "text-[11px] font-bold tracking-[0.08em] text-ter uppercase";

export function LiftsAdmin({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial);
  const [areas, setAreas] = useState(initial.areas.map((area) => ({ id: area.id as string | null, name: area.name })));
  const [requires, setRequires] = useState<string[]>(initial.requires);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const next = await save(body);
      setData(next);
      setAreas(next.areas.map((area) => ({ id: area.id as string | null, name: area.name })));
      setRequires(next.requires);
      setMessage({ ok: true, text: done });
    } catch (caught) {
      setMessage({ ok: false, text: caught instanceof Error ? caught.message : "That didn't work." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-accent" : "text-red-700 dark:text-red-300"}`}>
          {message.text}
        </p>
      )}

      <section className="space-y-3 rounded-lg border border-sep p-4">
        <h2 className={heading}>Areas</h2>
        <p className="text-sm text-sec">
          Parts of town people come from, in words everyone will recognise. Drivers and riders are matched within an area.
        </p>
        <ul className="space-y-2">
          {areas.map((area, index) => (
            <li key={area.id ?? `new-${index}`} className="flex gap-2">
              <input
                aria-label={`Area ${index + 1}`}
                value={area.name}
                maxLength={80}
                onChange={(e) => setAreas(areas.map((row, i) => (i === index ? { ...row, name: e.target.value } : row)))}
                className={input}
              />
              <button
                type="button"
                className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover"
                onClick={() => setAreas(areas.filter((_, i) => i !== index))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <button type="button" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover" onClick={() => setAreas([...areas, { id: null, name: "" }])}>
            Add an area
          </button>
          <button type="button" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60" onClick={() => submit({ areas }, "Areas saved.")}>
            Save areas
          </button>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-sep p-4">
        <h2 className={heading}>Children and adults who need care</h2>
        <p className="text-sm text-sec">
          What a driver must hold, current, on the safeguarding register to give a lift to anyone travelling with a child or an
          adult who needs care. The person asking says whether that&apos;s so. If a driver&apos;s clearance lapses, their lifts
          with a child are paused and their details hidden until it&apos;s renewed.
        </p>
        <div className="space-y-1">
          {CLEARANCE_KINDS.map((kind) => (
            <label key={kind} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={requires.includes(kind)}
                onChange={(e) => setRequires(e.target.checked ? [...requires, kind] : requires.filter((k) => k !== kind))}
              />
              <span className="first-letter:uppercase">{kindLabel(kind)}</span>
            </label>
          ))}
        </div>
        {requires.length === 0 && (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
            With nothing ticked, any member can give a child a lift.
          </p>
        )}
        <button type="button" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60" onClick={() => submit({ requires }, "Saved.")}>
          Save
        </button>
      </section>

      <section className="space-y-3">
        <h2 className={heading}>By area</h2>
        {data.areas.length === 0 ? (
          <p className="text-sm text-sec">No areas yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-sep">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ter">
                <tr>
                  <th className="px-3 py-2 font-medium">Area</th>
                  <th className="px-3 py-2 text-right font-medium">Drivers</th>
                  <th className="px-3 py-2 text-right font-medium">Seats</th>
                  <th className="px-3 py-2 text-right font-medium">Asking</th>
                  <th className="px-3 py-2 text-right font-medium">Still without a lift</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sep">
                {data.areas.map((area) => (
                  <tr key={area.id}>
                    <td className="px-3 py-2 text-ink">{area.name}</td>
                    <td className="px-3 py-2 text-right text-ink tabular-nums">{area.drivers}</td>
                    <td className="px-3 py-2 text-right text-ink tabular-nums">{area.seats}</td>
                    <td className="px-3 py-2 text-right text-ink tabular-nums">{area.riders}</td>
                    <td className="px-3 py-2 text-right text-ink tabular-nums">
                      {area.waiting}
                      {area.waitingNeedClearance > 0 && (
                        <span className="ml-1 text-xs text-sec">({area.waitingNeedClearance} need a cleared driver)</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className={heading}>Agreed lifts</h2>
        {data.lifts.length === 0 ? (
          <p className="text-sm text-sec">None yet.</p>
        ) : (
          <ul className="divide-y divide-sep rounded-lg border border-sep">
            {data.lifts.map((lift) => (
              <li key={lift.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm">
                <span className="text-ink">
                  {lift.driver} → {lift.rider}
                  <span className="ml-2 text-xs text-sec">
                    {lift.area} · {lift.passengers === 1 ? "1 person" : `${lift.passengers} people`}
                    {lift.withChild && " · a child"}
                    {lift.withAdultAtRisk && " · an adult who needs care"}
                  </span>
                </span>
                <span className={`text-xs ${lift.paused ? "font-medium text-amber-700 dark:text-amber-300" : "text-sec"}`}>
                  {lift.paused ? "Paused: the driver's clearance has lapsed" : lift.clearanceNeeded ? "Driver cleared" : "No clearance needed"}
                  {lift.agreedOn && ` · since ${lift.agreedOn}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
