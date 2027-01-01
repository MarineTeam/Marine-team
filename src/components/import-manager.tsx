"use client";

import { useCallback, useEffect, useState } from "react";
import type { ImportKind } from "@prisma/client";
import { LoadState, Problem } from "@/components/load-state";
import { FIELDS, MAX_BYTES, templateFor } from "@/lib/csv-import";

type Preview = {
  columns: Record<string, string>;
  warnings: string[];
  rowCount: number;
  counts: { create: number; exists: number; error: number };
  rows: { line: number; status: "create" | "exists" | "error"; message: string | null; summary: string }[];
};

type Batch = {
  id: string;
  kind: ImportKind;
  filename: string | null;
  rows: number;
  created: number;
  skipped: number;
  byEmail: string;
  createdAt: string;
  undoneAt: string | null;
};

const KINDS: Record<ImportKind, { label: string; about: string; noun: string }> = {
  PEOPLE: {
    label: "People and households",
    about:
      "One row per person: a name (or first and last name), and optionally their household, adult or child, date of birth and address. People in the same household share a household name. Import these first — gifts and the roll match against them.",
    noun: "people",
  },
  GIFTS: {
    label: "Gifts",
    about:
      "One row per gift: date, amount and fund, and optionally the giver, how it was given, a reference and a note. Funds and givers must already be here. With a reference, importing the same file again skips what it already brought in.",
    noun: "gifts",
  },
  MEMBERSHIP: {
    label: "Membership roll",
    about:
      "One row per joining or leaving: name, change and date. The change says how — baptism, profession, transfer in or restored; death, transfer out, request or lapsed — because the roll records them differently.",
    noun: "changes",
  },
};

const STATUS: Record<Preview["rows"][number]["status"], { label: string; className: string }> = {
  create: { label: "New", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300" },
  exists: { label: "Already here", className: "bg-chip text-sec" },
  error: { label: "Problem", className: "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300" },
};

/**
 * Bringing records in from a spreadsheet.
 *
 * Choose a file and read what it would do, row by row, before anything
 * happens. A file with any problem imports nothing; fix the rows the preview
 * names and choose it again. Every import can be undone until what it
 * brought in has been used.
 */
export function ImportManager() {
  const [kinds, setKinds] = useState<ImportKind[] | null>(null);
  const [history, setHistory] = useState<Batch[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [kind, setKind] = useState<ImportKind>("PEOPLE");
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/import").catch(() => null);
    if (!response?.ok) {
      setLoadError("Couldn't load imports.");
      return;
    }
    const body = await response.json();
    setKinds(body.kinds);
    setHistory(body.history);
    setKind((current) => (body.kinds.includes(current) ? current : body.kinds[0]));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function reset() {
    setFile(null);
    setPreview(null);
    setError(null);
  }

  async function post(url: string, body: unknown) {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(answer.error ?? "That didn't work.");
    return answer;
  }

  async function choose(chosen: File | undefined) {
    reset();
    setMessage(null);
    if (!chosen) return;
    if (chosen.size > MAX_BYTES) {
      setError("That file is too big — split it into smaller files of a few thousand rows.");
      return;
    }
    const text = await chosen.text();
    setFile({ name: chosen.name, text });
    setBusy(true);
    try {
      setPreview(await post("/api/admin/import/preview", { kind, text, filename: chosen.name }));
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't read that file.");
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    if (!file || !preview) return;
    setBusy(true);
    setError(null);
    try {
      const result = await post("/api/admin/import", { kind, text: file.text, filename: file.name });
      setMessage(`Imported ${result.created} ${KINDS[kind].noun}${result.skipped ? `; ${result.skipped} already here were left as they were` : ""}.`);
      reset();
      await load();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  async function undo(batch: Batch) {
    if (!window.confirm(`Undo this import? The ${batch.created} ${KINDS[batch.kind].noun} it added will be deleted.`)) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await post(`/api/admin/import/${batch.id}/undo`, {});
      setMessage(`Undone — ${result.removed} records removed.`);
      await load();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  if (!kinds) return <LoadState error={loadError} />;
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(templateFor(kind))}`;

  return (
    <div className="space-y-6">
      <div role="tablist" className="flex flex-wrap gap-1 text-sm">
        {kinds.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={kind === name}
            onClick={() => {
              setKind(name);
              reset();
              setMessage(null);
            }}
            className={`rounded-md px-3 py-1.5 ${kind === name ? "bg-chip font-medium text-ink" : "text-sec hover:bg-hover"}`}
          >
            {KINDS[name].label}
          </button>
        ))}
      </div>

      <section className="space-y-3 rounded-lg border border-sep p-4">
        <p className="text-sm text-sec">{KINDS[kind].about}</p>
        <p className="text-sm">
          <a href={template} download={`${kind.toLowerCase()}-template.csv`} className="text-accent hover:underline">
            Download a template
          </a>
          <span className="text-ter"> · Dates as 2025-04-03 or 03/04/2025 (day first). Comma, semicolon or tab separated.</span>
        </p>
        <label className="block text-sm">
          <span className="text-sec">Choose a CSV file</span>
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            disabled={busy}
            onChange={(e) => void choose(e.target.files?.[0])}
            className="mt-1 block w-full text-sm"
          />
        </label>
      </section>

      {error && <Problem>{error}</Problem>}
      {message && (
        <p className="text-sm text-sec" role="status">
          {message}
        </p>
      )}

      {preview && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink">
              <strong>{preview.counts.create}</strong> new · <strong>{preview.counts.exists}</strong> already here ·{" "}
              <strong className={preview.counts.error ? "text-red-600" : ""}>{preview.counts.error}</strong>{" "}
              {preview.counts.error === 1 ? "problem" : "problems"}
              <span className="text-ter"> — from {preview.rowCount} rows of {file?.name}</span>
            </p>
            <button
              type="button"
              disabled={busy || preview.counts.error > 0 || preview.counts.create === 0}
              onClick={run}
              className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60"
            >
              {busy ? "Importing…" : `Import ${preview.counts.create} ${KINDS[kind].noun}`}
            </button>
          </div>
          {preview.counts.error > 0 && (
            <p className="text-sm text-sec">Fix the rows marked as problems in your spreadsheet and choose the file again. Nothing is imported while any remain.</p>
          )}
          <p className="text-xs text-ter">
            Read from:{" "}
            {Object.entries(preview.columns)
              .map(([field, column]) => `${column} → ${FIELDS[kind].find((spec) => spec.key === field)?.label ?? field}`)
              .join(" · ")}
          </p>
          {preview.warnings.map((warning) => (
            <p key={warning} className="text-xs text-amber-700 dark:text-amber-400">
              {warning}
            </p>
          ))}
          <ul className="divide-y divide-sep rounded-lg border border-sep text-sm">
            {preview.rows.map((row) => (
              <li key={row.line} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2">
                <span className="w-12 shrink-0 text-xs text-ter tabular-nums">line {row.line}</span>
                <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${STATUS[row.status].className}`}>{STATUS[row.status].label}</span>
                <span className="min-w-0 text-ink">{row.summary}</span>
                {row.message && <span className={`text-xs ${row.status === "error" ? "text-red-600" : "text-ter"}`}>{row.message}</span>}
              </li>
            ))}
          </ul>
          {preview.rowCount > preview.rows.length && <p className="text-xs text-ter">Showing the first {preview.rows.length} rows, problems first.</p>}
        </section>
      )}

      {history.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-ink">Past imports</h2>
          <ul className="divide-y divide-sep rounded-lg border border-sep text-sm">
            {history.map((batch) => (
              <li key={batch.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span>
                  <span className="font-medium text-ink">{KINDS[batch.kind].label}</span>
                  <span className="text-sec"> · {batch.created} added{batch.skipped ? `, ${batch.skipped} already here` : ""}</span>
                  <span className="block text-xs text-ter">
                    {batch.filename ?? "a file"} · {new Date(batch.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                    {batch.byEmail}
                  </span>
                </span>
                {batch.undoneAt ? (
                  <span className="text-xs text-ter">Undone</span>
                ) : kinds.includes(batch.kind) ? (
                  <button type="button" disabled={busy} onClick={() => undo(batch)} className="text-xs text-red-600 hover:underline">
                    Undo
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
