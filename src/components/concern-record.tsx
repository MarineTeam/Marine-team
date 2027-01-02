"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ABOUT_LABELS, ENTRY_LABELS, LEAD_ENTRY_KINDS, STATUS_LABELS, type ConcernStatus } from "@/lib/concerns";
import type { concernForLead } from "@/lib/concerns-query";
import { formatIsoDate } from "@/lib/dates";

type Concern = Awaited<ReturnType<typeof concernForLead>>;

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const day = (iso: string) => formatIsoDate(iso, { weekday: false, year: true });

/** One concern, for a lead: what was raised, the record since, and what can be done with it. */
export function ConcernRecord({ initial }: { initial: Concern }) {
  const router = useRouter();
  const [concern, setConcern] = useState(initial);
  const [kind, setKind] = useState<(typeof LEAD_ENTRY_KINDS)[number]>("NOTE");
  const [body, setBody] = useState("");
  const [referredTo, setReferredTo] = useState("");
  const [status, setStatus] = useState<ConcernStatus>(initial.status);
  const [keepUntil, setKeepUntil] = useState(initial.keepUntil ?? initial.suggestedKeepUntil);
  const [shareTo, setShareTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(path: string, method: string, payload?: unknown) {
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/safeguarding/concerns/${concern.id}${path}`, {
      method,
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error ?? "That didn't save. Try again.");
      return null;
    }
    return json;
  }

  async function addEntry(event: React.FormEvent) {
    event.preventDefault();
    const saved = await send("/entries", "POST", { kind, body, referredTo: kind === "REFERRAL" ? referredTo : null });
    if (saved) {
      setConcern(saved);
      setBody("");
      setReferredTo("");
    }
  }

  async function saveStatus() {
    const saved = await send("", "PATCH", { status, keepUntil: status === "CLOSED" ? keepUntil : null });
    if (saved) setConcern(saved);
  }

  async function share() {
    const saved = await send("/share", "POST", { userId: shareTo });
    if (saved) {
      setConcern(saved);
      setShareTo("");
    }
  }

  async function keep() {
    const saved = await send("/keep", "POST", { keepUntil });
    if (saved) setConcern(saved);
  }

  async function remove() {
    if (!window.confirm(`Delete ${concern.reference} and its whole record? This can't be undone.`)) return;
    if (await send("", "DELETE")) router.push("/safeguarding");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight text-ink">
          {concern.reference}
          <span className="rounded bg-chip px-2 py-0.5 text-sm font-medium text-ink">{STATUS_LABELS[concern.status]}</span>
        </h1>
        <p className="text-sm text-sec">
          Raised {when(concern.raisedAt)} by {concern.reporterName}
          {concern.reporterEmail ? ` (${concern.reporterEmail})` : ""}
          {concern.reporterContact ? ` · ${concern.reporterContact}` : ""}
        </p>
      </div>

      <section className="space-y-3 rounded-lg border border-sep p-4">
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div>
            <dt className="inline text-sec">About: </dt>
            <dd className="inline text-ink">
              {ABOUT_LABELS[concern.about]}
              {concern.subjectName ? ` — ${concern.subjectName}` : ""}
            </dd>
          </div>
          {concern.happenedOn && (
            <div>
              <dt className="inline text-sec">When: </dt>
              <dd className="inline text-ink">{day(concern.happenedOn)}</dd>
            </div>
          )}
          {concern.place && (
            <div>
              <dt className="inline text-sec">Where: </dt>
              <dd className="inline text-ink">{concern.place}</dd>
            </div>
          )}
          {concern.othersAware && (
            <div>
              <dt className="inline text-sec">Others who know: </dt>
              <dd className="inline text-ink">{concern.othersAware}</dd>
            </div>
          )}
        </dl>
        {(concern.immediateDanger || concern.aboutWorker) && (
          <p className="flex flex-wrap gap-2 text-xs">
            {concern.immediateDanger && <span className="rounded bg-red-600 px-1.5 py-0.5 font-semibold text-white">They said somebody may be in danger now</span>}
            {concern.aboutWorker && <span className="rounded bg-chip px-1.5 py-0.5 font-semibold text-ink">About somebody who works or volunteers with the church</span>}
          </p>
        )}
        <div>
          <p className="text-xs font-semibold text-sec">What they wrote</p>
          <p className="mt-1 text-sm whitespace-pre-line text-ink">{concern.account}</p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-ink">Record</h2>
        {concern.entries.length === 0 && <p className="text-sm text-sec">Nothing recorded yet.</p>}
        <ol className="space-y-2">
          {concern.entries.map((entry) => (
            <li key={entry.id} className={`rounded-lg border px-4 py-2.5 ${entry.kind === "REPORTER" ? "border-accent" : "border-sep"}`}>
              <p className="text-xs text-sec">
                <span className="font-semibold text-ink">{ENTRY_LABELS[entry.kind]}</span>
                {entry.referredTo ? ` ${entry.referredTo}` : ""} · {entry.by} · {when(entry.at)}
              </p>
              <p className="mt-1 text-sm whitespace-pre-line text-ink">{entry.body}</p>
            </li>
          ))}
        </ol>
        <form onSubmit={addEntry} className="space-y-2 rounded-lg border border-sep p-4">
          <div className="flex flex-wrap gap-2">
            <label className="block text-sm">
              <span className="sr-only">Kind</span>
              <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} className={field}>
                {LEAD_ENTRY_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {ENTRY_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
            {kind === "REFERRAL" && (
              <label className="block min-w-56 flex-1 text-sm">
                <span className="sr-only">Referred to</span>
                <input required value={referredTo} onChange={(event) => setReferredTo(event.target.value)} placeholder="Children's social care, the police, the diocese…" className={field} />
              </label>
            )}
          </div>
          <textarea required value={body} onChange={(event) => setBody(event.target.value)} rows={3} placeholder="What happened, who said what, what was decided" aria-label="Entry" className={field} />
          <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
            Add to the record
          </button>
          <p className="text-xs text-ter">Entries can&apos;t be changed afterwards. To correct one, add another.</p>
        </form>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 rounded-lg border border-sep p-4">
          <h2 className="text-sm font-semibold text-ink">Status</h2>
          <select value={status} onChange={(event) => setStatus(event.target.value as ConcernStatus)} aria-label="Status" className={field}>
            {(Object.keys(STATUS_LABELS) as ConcernStatus[]).map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </select>
          {status === "CLOSED" && concern.status !== "CLOSED" && (
            <label className="block text-sm">
              <span className="text-sec">Comes up for review on</span>
              <input type="date" value={keepUntil} onChange={(event) => setKeepUntil(event.target.value)} className={field} />
              <span className="mt-1 block text-xs text-ter">Suggested from who it&apos;s about. Follow your denomination&apos;s guidance if it says otherwise.</span>
            </label>
          )}
          <button type="button" disabled={busy || status === concern.status} onClick={saveStatus} className={small}>
            Save status
          </button>
          {concern.status === "CLOSED" && concern.keepUntil && (
            <p className="text-xs text-sec">Comes up for review on {day(concern.keepUntil)}.</p>
          )}
        </div>

        <div className="space-y-2 rounded-lg border border-sep p-4">
          <h2 className="text-sm font-semibold text-ink">Who can read this</h2>
          <p className="text-sm text-ink">{concern.readers.join(", ")}</p>
          {concern.leftOff.length > 0 && <p className="text-xs text-sec">Left off by the person who raised it: {concern.leftOff.join(", ")}.</p>}
          {concern.canShareWith.length > 0 && (
            <div className="flex gap-2">
              <select value={shareTo} onChange={(event) => setShareTo(event.target.value)} aria-label="Share with" className={field}>
                <option value="">Share with another lead…</option>
                {concern.canShareWith.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.name}
                  </option>
                ))}
              </select>
              <button type="button" disabled={busy || !shareTo} onClick={share} className={`${small} mt-1`}>
                Share
              </button>
            </div>
          )}
        </div>
      </section>

      {concern.reviewDue && (
        <section className="space-y-2 rounded-lg border border-amber-400 p-4">
          <h2 className="text-sm font-semibold text-ink">Due for review</h2>
          <p className="text-sm text-sec">Decide whether to keep it longer or delete it with its record.</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block text-sm">
              <span className="text-sec">Keep until</span>
              <input type="date" value={keepUntil} onChange={(event) => setKeepUntil(event.target.value)} className={field} />
            </label>
            <button type="button" disabled={busy} onClick={keep} className={small}>
              Keep it
            </button>
            <button type="button" disabled={busy} onClick={remove} className="rounded-md px-3 py-1.5 text-sm text-red-600 hover:underline">
              Delete it
            </button>
          </div>
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer text-sec">Who has opened this ({concern.views.length})</summary>
        <ul className="mt-2 space-y-0.5 text-xs text-sec">
          {concern.views.map((view, index) => (
            <li key={index}>
              {view.name} · {when(view.at)}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
