"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LabelSheet } from "@/components/label-sheet";
import { DEFAULT_STOCK, LABEL_STOCKS, LABEL_STOCK_KEYS, SETUP_MINUTES, type LabelStock } from "@/lib/checkin-kiosk";

type Kiosk = {
  id: string;
  name: string;
  labelStock: LabelStock;
  linked: boolean;
  linkedAt: string | null;
  lastSeenAt: string | null;
  setupPending: boolean;
  setupExpiresAt: string | null;
  revokedAt: string | null;
};
type Family = { id: string; name: string; children: string[]; adults: string[]; hasCode: boolean };

const input = "rounded-md border border-sep bg-panel px-3 py-2 text-sm text-ink";
const button = "rounded-md border border-sep px-3 py-1.5 text-sm hover:bg-hover disabled:opacity-50";

function when(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function KioskAdmin({ initial }: { initial: Kiosk[] }) {
  const [kiosks, setKiosks] = useState(initial);
  const [name, setName] = useState("");
  const [stock, setStock] = useState<LabelStock>(DEFAULT_STOCK);
  const [setup, setSetup] = useState<{ name: string; code: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<{ id: number; stock: LabelStock } | null>(null);

  function replace(kiosk: Kiosk) {
    setKiosks((list) => (list.some((row) => row.id === kiosk.id) ? list.map((row) => (row.id === kiosk.id ? kiosk : row)) : [...list, kiosk]));
  }

  async function send(path: string, method: string, body?: unknown) {
    setError(null);
    const response = await fetch(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(json.error ?? "That didn't work.");
      return null;
    }
    return json;
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const json = await send("/api/admin/checkin/kiosks", "POST", { name, labelStock: stock });
    if (!json) return;
    replace(json.kiosk);
    setSetup({ name: json.kiosk.name, code: json.setupCode });
    setName("");
  }

  async function newCode(kiosk: Kiosk) {
    const json = await send(`/api/admin/checkin/kiosks/${kiosk.id}`, "PATCH", { newCode: true });
    if (!json) return;
    replace(json.kiosk);
    setSetup({ name: json.kiosk.name, code: json.setupCode });
  }

  async function changeStock(kiosk: Kiosk, labelStock: LabelStock) {
    const json = await send(`/api/admin/checkin/kiosks/${kiosk.id}`, "PATCH", { labelStock });
    if (json) replace(json.kiosk);
  }

  async function signOut(kiosk: Kiosk) {
    if (!window.confirm(`Sign out ${kiosk.name}? It stops working at once, and has to be added again to come back.`)) return;
    const json = await send(`/api/admin/checkin/kiosks/${kiosk.id}`, "DELETE");
    if (json) replace(json.kiosk);
  }

  const live = kiosks.filter((kiosk) => !kiosk.revokedAt);
  const gone = kiosks.filter((kiosk) => kiosk.revokedAt);
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  return (
    <div className="space-y-8">
      {error && (
        <p role="alert" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}

      {setup && (
        <div role="status" className="rounded-xl border-2 border-accent bg-accent-soft p-4">
          <p className="text-sm text-ink">
            On the tablet for <strong>{setup.name}</strong>, open <strong>{origin}/kiosk</strong> and type:
          </p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-widest text-ink">{setup.code}</p>
          <p className="mt-2 text-sm text-sec">
            It works once, for {SETUP_MINUTES} minutes, and isn&apos;t shown again. Nobody needs to sign
            in on the tablet.
          </p>
          <button type="button" className={`${button} mt-3`} onClick={() => setSetup(null)}>
            Done
          </button>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-ink">Tablets</h2>
        {live.length === 0 && <p className="text-sm text-sec">None yet.</p>}
        <ul className="space-y-2">
          {live.map((kiosk) => (
            <li key={kiosk.id} className="rounded-lg border border-sep px-3 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium text-ink">{kiosk.name}</span>
                <span className="text-xs text-sec">
                  {kiosk.linked
                    ? `Set up ${when(kiosk.linkedAt)} · last seen ${when(kiosk.lastSeenAt)}`
                    : kiosk.setupPending
                      ? `Waiting to be set up, until ${when(kiosk.setupExpiresAt)}`
                      : "Not set up — make a setup code"}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="text-sm text-sec">
                  Labels{" "}
                  <select
                    className={input}
                    value={kiosk.labelStock}
                    onChange={(event) => void changeStock(kiosk, event.target.value as LabelStock)}
                  >
                    {LABEL_STOCK_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {LABEL_STOCKS[key].name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className={button} onClick={() => setTest({ id: Date.now(), stock: kiosk.labelStock })}>
                  Test print here
                </button>
                <button type="button" className={button} onClick={() => void newCode(kiosk)}>
                  {kiosk.linked ? "Set up again" : "New setup code"}
                </button>
                <button type="button" className={`${button} text-red-600`} onClick={() => void signOut(kiosk)}>
                  Sign out
                </button>
              </div>
            </li>
          ))}
        </ul>

        <form onSubmit={add} className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-sep p-3">
          <label className="flex flex-col text-sm text-sec">
            Add a tablet
            <input className={input} value={name} onChange={(event) => setName(event.target.value)} placeholder="Front door" maxLength={60} />
          </label>
          <label className="flex flex-col text-sm text-sec">
            Its label printer takes
            <select className={input} value={stock} onChange={(event) => setStock(event.target.value as LabelStock)}>
              {LABEL_STOCK_KEYS.map((key) => (
                <option key={key} value={key}>
                  {LABEL_STOCKS[key].name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={!name.trim()} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            Add
          </button>
        </form>

        <details className="text-sm text-sec">
          <summary className="cursor-pointer">Setting up the tablet and printer</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Connect the label printer to the tablet (or the small computer driving it) and make it
              the default printer, with the paper size set to the labels chosen here.
            </li>
            <li>
              So labels print without a dialog, run Chrome full screen with{" "}
              <code>--kiosk --kiosk-printing</code> and open <code>/kiosk</code>. On an iPad, AirPrint
              shows a print sheet each time.
            </li>
            <li>
              The family QR code is read by the tablet&apos;s front camera, or by a handheld scanner
              plugged in as a keyboard.
            </li>
            <li>
              Lookups only work on a day a check-in room is open, and a tablet can make{" "}
              thirty a minute.
            </li>
          </ul>
        </details>

        {gone.length > 0 && (
          <p className="text-xs text-ter">Signed out: {gone.map((kiosk) => `${kiosk.name} (${when(kiosk.revokedAt)})`).join(", ")}</p>
        )}
      </section>

      <FamilyCards />

      {test && <TestPrint key={test.id} stock={test.stock} />}
    </div>
  );
}

function TestPrint({ stock }: { stock: LabelStock }) {
  useEffect(() => {
    const timer = window.setTimeout(() => window.print(), 50);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <LabelSheet
      stock={stock}
      church="Test print"
      labels={[{ name: "Alexandra", where: "Little Fish, Room 2", code: "ACDE", flag: true, date: "Sun, Jan 3" }]}
      slips={[{ code: "ACDE", names: ["Alexandra", "Sam"], where: "Little Fish, Room 2", date: "Sun, Jan 3", screen: true }]}
    />
  );
}

function FamilyCards() {
  const [query, setQuery] = useState("");
  const [families, setFamilies] = useState<Family[] | null>(null);

  async function search(event: React.FormEvent) {
    event.preventDefault();
    const response = await fetch(`/api/admin/checkin/families?q=${encodeURIComponent(query)}`);
    const json = await response.json().catch(() => ({}));
    setFamilies(response.ok ? json.families : []);
  }

  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-ink">Family cards</h2>
      <p className="text-sm text-sec">
        Members find their family&apos;s code in the app, under their profile. For a family without
        the app, print a card here.
      </p>
      <form onSubmit={search} className="flex gap-2">
        <input
          className={`${input} flex-1`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Anybody's name in the family"
          aria-label="Find a family"
        />
        <button type="submit" disabled={query.trim().length < 2} className={button}>
          Find
        </button>
      </form>
      {families && families.length === 0 && <p className="text-sm text-sec">No family with children matches that.</p>}
      {families && families.length > 0 && (
        <ul className="divide-y divide-sep rounded-lg border border-sep">
          {families.map((family) => (
            <li key={family.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0">
                <span className="font-medium text-ink">{family.name}</span>
                <span className="block truncate text-xs text-sec">
                  {[...family.adults, ...family.children].join(", ")}
                </span>
              </span>
              <Link href={`/admin/checkin/card/${family.id}`} className={button}>
                {family.hasCode ? "Print card" : "Make a card"}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
