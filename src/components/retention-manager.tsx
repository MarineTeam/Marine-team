"use client";

import { useCallback, useEffect, useState } from "react";
import type { RetentionKind } from "@prisma/client";
import { LoadState, Problem } from "@/components/load-state";
import { MONTH_CHOICES, periodLabel } from "@/lib/retention";

type Kind = {
  kind: RetentionKind;
  label: string;
  covers: string;
  minMonths: number;
  suggestedMonths: number;
  months: number | null;
  dueNow: number | null;
  dueInThirtyDays: number | null;
  ifSuggested: number | null;
};

type State = {
  kinds: Kind[];
  notCovered: { label: string; why: string }[];
  history: { id: string; kind: RetentionKind; cutoff: string; deleted: number; byEmail: string | null; ranAt: string }[];
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * How long each kind of record is kept.
 *
 * Every number on this screen comes from the same query that does the
 * deleting, so "12 would go tonight" is the twelve that go. Nothing is
 * deleted by choosing a period here: that happens overnight, or by pressing
 * "Delete now" on one kind, after being told how many.
 */
export function RetentionManager() {
  const [state, setState] = useState<State | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<RetentionKind | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/retention").catch(() => null);
    if (response?.ok) setState(await response.json());
    else setLoadError("Couldn't load the retention settings.");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function call(kind: RetentionKind, url: string, method: string, body: unknown, done: (answer: { deleted?: number }) => string) {
    setBusy(kind);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(answer.error ?? "That didn't work.");
      setMessage(done(answer));
      await load();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    } finally {
      setBusy(null);
    }
  }

  if (!state) return <LoadState error={loadError} />;
  const labelOf = (kind: RetentionKind) => state.kinds.find((entry) => entry.kind === kind)?.label ?? kind;

  return (
    <div className="space-y-6">
      {error && <Problem>{error}</Problem>}
      {message && (
        <p className="text-sm text-sec" role="status">
          {message}
        </p>
      )}

      <ul className="divide-y divide-sep rounded-lg border border-sep">
        {state.kinds.map((entry) => (
          <li key={entry.kind} className="space-y-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">{entry.label}</p>
                <p className="text-xs text-sec">{entry.covers}</p>
              </div>
              <label className="shrink-0 text-sm">
                <span className="sr-only">How long to keep {entry.label}</span>
                <select
                  value={entry.months ?? ""}
                  disabled={busy !== null}
                  onChange={(e) => {
                    const months = e.target.value === "" ? null : Number(e.target.value);
                    void call(entry.kind, "/api/admin/retention", "PATCH", { kind: entry.kind, months }, () =>
                      months === null
                        ? `${entry.label} will be kept.`
                        : `${entry.label} will be kept for ${periodLabel(months)}. Nothing has been deleted yet.`,
                    );
                  }}
                  className="rounded-md border border-sep bg-transparent px-2 py-1.5"
                >
                  <option value="">Keep</option>
                  {MONTH_CHOICES.filter((months) => months >= entry.minMonths).map((months) => (
                    <option key={months} value={months}>
                      {periodLabel(months)}
                      {months === entry.suggestedMonths ? " (suggested)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {entry.months === null ? (
              <p className="text-xs text-ter">
                Kept for now. At the suggested {periodLabel(entry.suggestedMonths)},{" "}
                {entry.ifSuggested === 0
                  ? "nothing would go yet."
                  : `${plural(entry.ifSuggested ?? 0, "record", "records")} would go tonight.`}
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className={entry.dueNow ? "font-medium text-amber-700 dark:text-amber-400" : "text-ter"}>
                  {entry.dueNow ? `${plural(entry.dueNow, "record goes", "records go")} tonight` : "Nothing due tonight"}
                  {entry.dueInThirtyDays ? ` · ${entry.dueInThirtyDays} more over the next 30 days` : ""}
                </span>
                {entry.dueNow ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `${entry.label}: delete ${plural(entry.dueNow!, "record", "records")} now? This can't be undone.`,
                        )
                      ) {
                        return;
                      }
                      void call(entry.kind, "/api/admin/retention/apply", "POST", { kind: entry.kind }, (answer) =>
                        `${entry.label}: ${plural(answer.deleted ?? 0, "record", "records")} deleted.`,
                      );
                    }}
                    className="rounded-md border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    Delete now
                  </button>
                ) : null}
              </div>
            )}
          </li>
        ))}
      </ul>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-ink">Not deleted by age, on purpose</h2>
        <ul className="space-y-1.5 text-sm">
          {state.notCovered.map((entry) => (
            <li key={entry.label}>
              <span className="font-medium text-ink">{entry.label}.</span> <span className="text-sec">{entry.why}</span>
            </li>
          ))}
        </ul>
      </section>

      {state.history.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-ink">What has been deleted</h2>
          <ul className="divide-y divide-sep rounded-lg border border-sep text-sm">
            {state.history.map((run) => (
              <li key={run.id} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                <span>
                  <span className="font-medium text-ink">{labelOf(run.kind)}</span>:{" "}
                  {plural(run.deleted, "record", "records")} older than {date(run.cutoff)}
                </span>
                <span className="text-xs text-ter">
                  {date(run.ranAt)} · {run.byEmail ?? "overnight"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
