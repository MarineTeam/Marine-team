"use client";

import { useCallback, useEffect, useState } from "react";
import type { FeedbackKind, FeedbackStatus } from "@prisma/client";
import { LoadState, Problem } from "@/components/load-state";
import { statusLabel } from "@/lib/feedback";

type Item = {
  id: string;
  kind: FeedbackKind;
  status: FeedbackStatus;
  source: "ERROR_PAGE" | "FORM";
  body: string;
  reporter: string | null;
  canReply: boolean;
  askers: number;
  createdAt: string;
  path: string | null;
  errorDigest: string | null;
  errorMessage: string | null;
  device: string | null;
  userAgent: string | null;
  installed: boolean | null;
  online: boolean | null;
  locale: string | null;
  pageVersion: string | null;
  serverVersion: string | null;
  olderBuild: boolean | null;
  reply: string | null;
  repliedAt: string | null;
  note: string | null;
  handledByEmail: string | null;
  duplicates: { id: string; body: string; reporter: string | null; createdAt: string; path: string | null; device: string | null }[];
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const short = (text: string, max = 70) => (text.length > max ? `${text.slice(0, max).trimEnd()}…` : text || "(nothing typed)");

/** The buttons for each step, worded for the kind of report. */
const ACTIONS: Record<FeedbackKind, { accept: string; done: string; decline: string }> = {
  PROBLEM: { accept: "Confirm", done: "Mark fixed", decline: "Won't fix" },
  IDEA: { accept: "Plan it", done: "Mark done", decline: "Not planning it" },
};

/**
 * The queue of problems and ideas.
 *
 * Unread first and oldest first, then the acknowledged ones most-asked first.
 * A status button sends whatever is in the reply box with it, so "Mark fixed"
 * with a line of explanation is one notification to the reporter, not two.
 */
export function FeedbackQueue() {
  const [view, setView] = useState<"open" | "closed">("open");
  const [items, setItems] = useState<Item[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async (which: "open" | "closed") => {
    const response = await fetch(`/api/admin/feedback?view=${which}`).catch(() => null);
    if (response?.ok) {
      setItems((await response.json()).items);
      setLoadError(null);
    } else {
      setLoadError("Couldn't load the reports.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(view);
  }, [load, view]);

  return (
    <div className="space-y-4">
      <div role="tablist" className="flex gap-1 text-sm">
        {(["open", "closed"] as const).map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={view === name}
            onClick={() => {
              setItems(null);
              setView(name);
            }}
            className={`rounded-md px-3 py-1.5 ${view === name ? "bg-chip font-medium text-ink" : "text-sec hover:bg-hover"}`}
          >
            {name === "open" ? "Open" : "Dealt with"}
          </button>
        ))}
      </div>

      {items === null ? (
        <LoadState error={loadError} />
      ) : items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">
          {view === "open" ? "Nothing waiting. Everything anybody has told us has been dealt with." : "Nothing dealt with yet."}
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <ReportCard
              key={item.id}
              item={item}
              others={items.filter((other) => other.id !== item.id)}
              onChanged={() => load(view)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function ReportCard({ item, others, onChanged }: { item: Item; others: Item[]; onChanged: () => Promise<void> }) {
  const [reply, setReply] = useState(item.reply ?? "");
  const [note, setNote] = useState(item.note ?? "");
  const [mergeInto, setMergeInto] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const actions = ACTIONS[item.kind];
  const open = item.status === "NEW" || item.status === "ACCEPTED";

  async function patch(target: string, body: Record<string, unknown>, done: (answer: { notified: number }) => string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/feedback/${target}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const answer = await response.json();
      if (!response.ok) throw new Error(answer.error ?? "Couldn't save that.");
      setMessage(done(answer));
      await onChanged();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  const told = ({ notified }: { notified: number }) =>
    notified === 0 ? "Saved." : notified === 1 ? "Saved, and they've been told." : `Saved, and all ${notified} of them have been told.`;

  // The reply box goes with a status change only when there's something in it
  // that hasn't been sent.
  const withReply = () => (reply.trim() && reply.trim() !== (item.reply ?? "") ? { reply } : {});

  async function remove() {
    if (!window.confirm("Delete this report for good? Use this for spam — anything merged into it goes back in the queue.")) {
      return;
    }
    setBusy(true);
    const response = await fetch(`/api/admin/feedback/${item.id}`, { method: "DELETE" });
    setBusy(false);
    if (response.ok) await onChanged();
    else setError("Couldn't delete that.");
  }

  const mergeable = others.filter((other) => other.kind === item.kind);

  return (
    <li id={item.id} className="space-y-3 rounded-lg border border-sep p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span
          className={`rounded px-1.5 py-0.5 font-medium ${
            item.kind === "PROBLEM"
              ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
              : "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
          }`}
        >
          {item.kind === "PROBLEM" ? "Problem" : "Idea"}
        </span>
        <span className="rounded bg-chip px-1.5 py-0.5 font-medium text-sec">{statusLabel(item.kind, item.status)}</span>
        {item.askers > 1 && <span className="font-medium text-ink">{item.askers} people</span>}
        <span className="text-ter">
          {item.reporter ? `From ${item.reporter}` : "From a visitor"} · {when(item.createdAt)}
          {item.source === "ERROR_PAGE" && " · from the error screen"}
        </span>
      </div>

      <p className="text-sm whitespace-pre-wrap text-ink">
        {item.body || <span className="text-ter">Nothing typed — the details below are the report.</span>}
      </p>

      {item.kind === "PROBLEM" && (
        <details className="rounded-md bg-chip px-3 py-2 text-xs text-sec">
          <summary className="cursor-pointer text-ink">What came with it</summary>
          <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1">
            {item.path && <Detail label="Page" value={item.path} mono />}
            {item.device && <Detail label="Device" value={item.device} title={item.userAgent ?? undefined} />}
            {item.installed !== null && <Detail label="Using" value={item.installed ? "The installed app" : "A browser tab"} />}
            {item.online === false && <Detail label="Connection" value="Offline when it happened" />}
            {item.locale && <Detail label="Language" value={item.locale} />}
            {item.errorDigest && <Detail label="Error id" value={item.errorDigest} mono />}
            {item.errorMessage && <Detail label="Error" value={item.errorMessage} mono />}
            {(item.pageVersion || item.serverVersion) && (
              <Detail
                label="Build"
                value={`page ${item.pageVersion?.slice(0, 7) ?? "unknown"} · server ${item.serverVersion?.slice(0, 7) ?? "unknown"}`}
                mono
              />
            )}
          </dl>
          {item.olderBuild && (
            <p className="mt-2 text-amber-700 dark:text-amber-400">
              Their page was from an older build than the one now running — reloading may be all it needs.
            </p>
          )}
          {item.errorDigest && (
            <p className="mt-2 text-ter">The error id matches the line for this error in the server&apos;s logs.</p>
          )}
        </details>
      )}

      {item.duplicates.length > 0 && (
        <div className="space-y-1 text-sm">
          <p className="text-xs font-semibold text-ter uppercase">The same from {item.duplicates.length} more</p>
          <ul className="space-y-1">
            {item.duplicates.map((dup) => (
              <li key={dup.id} className="flex items-start justify-between gap-3 rounded-md border border-sep px-3 py-2">
                <span className="min-w-0">
                  <span className="block whitespace-pre-wrap text-ink">{short(dup.body, 200)}</span>
                  <span className="block text-xs text-ter">
                    {dup.reporter ?? "A visitor"} · {when(dup.createdAt)}
                    {dup.device && ` · ${dup.device}`}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => patch(dup.id, { duplicateOfId: null }, () => "Put back in the queue on its own.")}
                  className="shrink-0 text-xs text-accent hover:underline"
                >
                  Not the same
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-2">
        <label className="block text-sm">
          <span className="text-sec">Reply</span>
          <textarea
            rows={2}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            disabled={!item.canReply}
            placeholder={item.canReply ? "What happened, in a line — they'll see it on their Tell us page and in their inbox." : ""}
            className="mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm disabled:opacity-60"
          />
        </label>
        {/* Outside the label, so the box is still called "Reply" to a screen reader. */}
        {!item.canReply && <p className="text-xs text-ter">From a visitor — there&apos;s nobody to reply to.</p>}

        <div className="flex flex-wrap items-center gap-2">
          {open && item.status === "NEW" && (
            <Action disabled={busy} onClick={() => patch(item.id, { status: "ACCEPTED", ...withReply() }, told)}>
              {actions.accept}
            </Action>
          )}
          {open && (
            <>
              <Action primary disabled={busy} onClick={() => patch(item.id, { status: "DONE", ...withReply() }, told)}>
                {actions.done}
              </Action>
              <Action disabled={busy} onClick={() => patch(item.id, { status: "DECLINED", ...withReply() }, told)}>
                {actions.decline}
              </Action>
            </>
          )}
          {!open && (
            <Action disabled={busy} onClick={() => patch(item.id, { status: "ACCEPTED" }, () => "Reopened.")}>
              Reopen
            </Action>
          )}
          {item.canReply && (
            <Action
              disabled={busy || !reply.trim() || reply.trim() === (item.reply ?? "")}
              onClick={() => patch(item.id, { reply }, told)}
            >
              Send reply only
            </Action>
          )}
        </div>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-sec">Note, merging and deleting</summary>
        <div className="mt-2 space-y-3">
          <label className="block">
            <span className="text-xs text-sec">Note — for whoever deals with it, never shown to the reporter</span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm"
            />
          </label>
          <Action disabled={busy || note === (item.note ?? "")} onClick={() => patch(item.id, { note }, () => "Note saved.")}>
            Save note
          </Action>

          {open && mergeable.length > 0 && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-xs text-sec">
                Same as another report
                <select
                  value={mergeInto}
                  onChange={(e) => setMergeInto(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-sep bg-transparent px-2 py-1.5 text-sm text-ink"
                >
                  <option value="">Choose…</option>
                  {mergeable.map((other) => (
                    <option key={other.id} value={other.id}>
                      {short(other.body)} ({when(other.createdAt)})
                    </option>
                  ))}
                </select>
              </label>
              <Action
                disabled={busy || !mergeInto}
                onClick={() =>
                  patch(item.id, { duplicateOfId: mergeInto }, () => "Merged. They'll hear when that one is answered.")
                }
              >
                Merge
              </Action>
            </div>
          )}

          <button type="button" disabled={busy} onClick={remove} className="text-xs text-red-600 hover:underline">
            Delete — for spam
          </button>
        </div>
      </details>

      {item.handledByEmail && <p className="text-xs text-ter">Last dealt with by {item.handledByEmail}</p>}
      {error && <Problem>{error}</Problem>}
      {message && (
        <p className="text-sm text-sec" role="status">
          {message}
        </p>
      )}
    </li>
  );
}

function Detail({ label, value, mono, title }: { label: string; value: string; mono?: boolean; title?: string }) {
  return (
    <>
      <dt className="text-ter">{label}</dt>
      <dd className={`min-w-0 break-words text-ink ${mono ? "font-mono" : ""}`} title={title}>
        {value}
      </dd>
    </>
  );
}

function Action({
  children,
  onClick,
  disabled,
  primary,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        primary
          ? "btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60"
          : "rounded-md border border-sep px-3 py-1.5 text-sm hover:bg-hover disabled:opacity-60"
      }
    >
      {children}
    </button>
  );
}
