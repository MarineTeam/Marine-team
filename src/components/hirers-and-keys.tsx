"use client";

import { useState } from "react";
import { formatIsoDate } from "@/lib/dates";
import type { hirerList, keyList } from "@/lib/hire-query";

type Hirer = Awaited<ReturnType<typeof hirerList>>[number];
type Key = Awaited<ReturnType<typeof keyList>>[number];

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";

async function call<T>(url: string, method: string, body?: unknown): Promise<{ ok: true; json: T } | { ok: false; error: string }> {
  const response = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = await response.json().catch(() => ({}));
  return response.ok ? { ok: true, json } : { ok: false, error: json.error === "Invalid request" ? "Something in the form isn't right." : (json.error ?? "That didn't save.") };
}

/** The groups that hire regularly, and the keys to the building: who has each, and since when. */
export function HirersAndKeys({ initialHirers, initialKeys }: { initialHirers: Hirer[]; initialKeys: Key[] }) {
  const [hirers, setHirers] = useState(initialHirers);
  const [keys, setKeys] = useState(initialKeys);
  return (
    <div className="space-y-8">
      <Keys keys={keys} setKeys={setKeys} hirers={hirers} />
      <Hirers hirers={hirers} setHirers={setHirers} />
    </div>
  );
}

function Keys({ keys, setKeys, hirers }: { keys: Key[]; setKeys: (keys: Key[]) => void; hirers: Hirer[] }) {
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function save(id: string | null, body: unknown) {
    setError(null);
    const result = await call<{ keys: Key[] }>(id ? `/api/admin/hire/keys/${id}` : "/api/admin/hire/keys", id ? "PATCH" : "POST", body);
    if (result.ok) setKeys(result.json.keys);
    else setError(result.error);
    return result.ok;
  }

  async function remove(id: string) {
    const result = await call<{ keys: Key[] }>(`/api/admin/hire/keys/${id}`, "DELETE");
    if (result.ok) setKeys(result.json.keys);
  }

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-ink">Keys</h2>
      {keys.length === 0 && <p className="text-sm text-sec">No keys listed yet.</p>}
      <ul className="divide-y divide-sep rounded-lg border border-sep">
        {keys.map((key) => (
          <KeyRow key={key.id} entry={key} hirers={hirers} save={save} remove={() => remove(key.id)} />
        ))}
      </ul>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await save(null, { label, hirerId: null, holderName: null, since: null, notes: null })) setLabel("");
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="block min-w-48 flex-1 text-sm">
          <span className="text-sec">Add a key</span>
          <input required value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Hall front door, no. 3" className={field} />
        </label>
        <button type="submit" className={small}>
          Add
        </button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

function KeyRow({ entry, hirers, save, remove }: { entry: Key; hirers: Hirer[]; save: (id: string, body: unknown) => Promise<boolean>; remove: () => void }) {
  const [giving, setGiving] = useState(false);
  const [to, setTo] = useState("");
  const [name, setName] = useState("");
  const base = { label: entry.label, notes: entry.notes, since: null };
  return (
    <li className="space-y-2 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink">{entry.label}</span>
        {entry.holder ? (
          <span className="text-sec">
            with {entry.holder}
            {entry.since ? ` since ${formatIsoDate(entry.since, { weekday: false, year: true })}` : ""}
          </span>
        ) : (
          <span className="text-sec">in the office</span>
        )}
        {entry.overdue && <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">Their bookings have finished</span>}
        <span className="ml-auto flex gap-3 text-xs">
          {entry.holder ? (
            <button type="button" onClick={() => save(entry.id, { ...base, hirerId: null, holderName: null })} className="text-accent hover:underline">
              It&apos;s back
            </button>
          ) : (
            <button type="button" onClick={() => setGiving(!giving)} className="text-accent hover:underline">
              Give it to…
            </button>
          )}
          {!entry.holder && (
            <button type="button" onClick={() => window.confirm(`Take ${entry.label} off the list?`) && remove()} className="text-sec hover:text-red-600">
              Remove
            </button>
          )}
        </span>
      </div>
      {giving && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const ok = await save(entry.id, { ...base, hirerId: to || null, holderName: to ? null : name || null });
            if (ok) setGiving(false);
          }}
          className="flex flex-wrap items-end gap-2 rounded-md bg-chip p-3"
        >
          <label className="block text-sm">
            <span className="text-sec">A hirer</span>
            <select value={to} onChange={(event) => setTo(event.target.value)} className={field}>
              <option value="">—</option>
              {hirers.map((hirer) => (
                <option key={hirer.id} value={hirer.id}>
                  {hirer.name}
                </option>
              ))}
            </select>
          </label>
          <span className="pb-2 text-sec">or</span>
          <label className="block text-sm">
            <span className="text-sec">Somebody else</span>
            <input value={name} onChange={(event) => setName(event.target.value)} disabled={Boolean(to)} placeholder="The caretaker" className={field} />
          </label>
          <button type="submit" disabled={!to && !name.trim()} className={small}>
            Give
          </button>
        </form>
      )}
    </li>
  );
}

const blankHirer = { name: "", contactName: "", contactEmail: "", contactPhone: "", community: false, notes: "" };

function Hirers({ hirers, setHirers }: { hirers: Hirer[]; setHirers: (hirers: Hirer[]) => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState(blankHirer);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const result = await call<{ hirers: Hirer[] }>(editing === "new" ? "/api/admin/hire/hirers" : `/api/admin/hire/hirers/${editing}`, editing === "new" ? "POST" : "PATCH", form);
    if (!result.ok) return setError(result.error);
    setHirers(result.json.hirers);
    setEditing(null);
  }

  const editor = (
    <form onSubmit={save} className="grid gap-3 rounded-lg border border-sep p-4 sm:grid-cols-2">
      <label className="block text-sm sm:col-span-2">
        <span className="text-sec">Group</span>
        <input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={field} />
      </label>
      <label className="block text-sm">
        <span className="text-sec">Contact</span>
        <input required value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} className={field} />
      </label>
      <label className="block text-sm">
        <span className="text-sec">Phone</span>
        <input value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} className={field} />
      </label>
      <label className="block text-sm sm:col-span-2">
        <span className="text-sec">Email</span>
        <input type="email" required value={form.contactEmail} onChange={(event) => setForm({ ...form, contactEmail: event.target.value })} className={field} />
      </label>
      <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
        <input type="checkbox" checked={form.community} onChange={(event) => setForm({ ...form, community: event.target.checked })} className="size-4" />
        Charges the community rate
      </label>
      <label className="block text-sm sm:col-span-2">
        <span className="text-sec">Notes</span>
        <textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} rows={2} className={field} />
      </label>
      {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="btn-primary rounded-md px-3 py-1.5 text-sm text-white">
          Save
        </button>
        <button type="button" onClick={() => setEditing(null)} className={small}>
          Cancel
        </button>
      </div>
    </form>
  );

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">Regular hirers</h2>
        <button
          type="button"
          onClick={() => {
            setForm(blankHirer);
            setEditing("new");
          }}
          className={small}
        >
          Add a hirer
        </button>
      </div>
      {editing === "new" && editor}
      {hirers.length === 0 && editing !== "new" && <p className="text-sm text-sec">Nobody yet. A hire can be saved as a regular hirer from its page.</p>}
      <ul className="space-y-2">
        {hirers.map((hirer) =>
          editing === hirer.id ? (
            <li key={hirer.id}>{editor}</li>
          ) : (
            <li key={hirer.id} className="rounded-lg border border-sep px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-ink">{hirer.name}</span>
                {hirer.community && <span className="rounded bg-chip px-1.5 py-0.5 text-[11px] font-semibold text-ink">Community rate</span>}
                <button
                  type="button"
                  onClick={() => {
                    setForm({ ...hirer, contactPhone: hirer.contactPhone ?? "", notes: hirer.notes ?? "" });
                    setEditing(hirer.id);
                  }}
                  className="ml-auto text-xs text-accent hover:underline"
                >
                  Edit
                </button>
              </div>
              <p className="text-sec">
                {hirer.contactName} · {hirer.contactEmail}
                {hirer.contactPhone ? ` · ${hirer.contactPhone}` : ""}
              </p>
              <p className="text-xs text-sec">
                {hirer.hires} confirmed {hirer.hires === 1 ? "hire" : "hires"}
                {hirer.next ? ` · next ${new Date(hirer.next).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}` : ""}
                {hirer.keys.length > 0 ? ` · holds ${hirer.keys.join(", ")}` : ""}
              </p>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
