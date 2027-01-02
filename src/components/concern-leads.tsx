"use client";

import { useState } from "react";
import type { leadsForAdmin } from "@/lib/concerns-query";

type Data = Awaited<ReturnType<typeof leadsForAdmin>>;

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";

/** The list of leads, and who to go to outside the church. */
export function ConcernLeads({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial);
  const [email, setEmail] = useState("");
  const [deputy, setDeputy] = useState(false);
  const [contact, setContact] = useState(initial.outsideContact ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(method: "PUT" | "PATCH", payload: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/concerns", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setMessage({ ok: false, text: json.error === "Invalid request" ? "That isn't an email address." : (json.error ?? "That didn't save.") });
      return false;
    }
    setData(json);
    setMessage({ ok: true, text: done });
    return true;
  }

  const current = data.leads.map((lead) => ({ email: lead.email, deputy: lead.deputy }));

  return (
    <div className="space-y-6">
      {data.unreadable > 0 && (
        <p className="rounded-md border border-amber-400 px-3 py-2 text-sm text-ink">
          {data.unreadable} open {data.unreadable === 1 ? "concern has" : "concerns have"} nobody who can read {data.unreadable === 1 ? "it" : "them"}. Name a lead and
          they&apos;ll see {data.unreadable === 1 ? "it" : "them"}.
        </p>
      )}
      <section className="space-y-2">
        {data.leads.length === 0 ? (
          <p className="text-sm text-sec">Nobody yet. Until somebody is named, members are shown the contact below instead of a form.</p>
        ) : (
          <ul className="divide-y divide-sep rounded-lg border border-sep">
            {data.leads.map((lead) => (
              <li key={lead.userId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-48 flex-1">
                  <p className="text-sm font-medium text-ink">{lead.name}</p>
                  <p className="text-xs text-sec">
                    {lead.email} · {lead.deputy ? "Deputy" : "Lead"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  className={small}
                  onClick={() =>
                    send("PUT", { leads: current.map((row) => (row.email === lead.email ? { ...row, deputy: !row.deputy } : row)) }, "Saved. The leads have been told.")
                  }
                >
                  {lead.deputy ? "Make lead" : "Make deputy"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="text-sm text-red-600 hover:underline disabled:opacity-60"
                  onClick={() => {
                    if (window.confirm(`${lead.name} will no longer be able to read any concern. Carry on?`)) {
                      void send("PUT", { leads: current.filter((row) => row.email !== lead.email) }, "Removed. The leads have been told.");
                    }
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (await send("PUT", { leads: [...current, { email, deputy }] }, "Added. The leads have been told.")) {
              setEmail("");
              setDeputy(false);
            }
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <label className="block min-w-64 flex-1 text-sm">
            <span className="text-sec">Add somebody by the email they sign in with</span>
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className={field} />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm text-ink">
            <input type="checkbox" checked={deputy} onChange={(event) => setDeputy(event.target.checked)} className="size-4" />
            Deputy
          </label>
          <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-2 text-sm text-white disabled:opacity-60">
            Add
          </button>
        </form>
      </section>

      <section className="space-y-2">
        <label className="block text-sm">
          <span className="font-medium text-ink">Who to contact outside the church</span>
          <span className="block text-xs text-sec">Shown on the form, for when the right person to tell isn&apos;t one of the church&apos;s own.</span>
          <textarea value={contact} onChange={(event) => setContact(event.target.value)} rows={3} placeholder="Diocesan safeguarding adviser: 01234 567890" className={field} />
        </label>
        <button type="button" disabled={busy} className={small} onClick={() => send("PATCH", { outsideContact: contact }, "Saved.")}>
          Save
        </button>
      </section>

      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-sec" : "text-red-600"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
