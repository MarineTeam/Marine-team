"use client";

import { useState } from "react";
import { CALL_REASONS, REASON_BUTTONS, type CallReason } from "@/lib/checkin-calls";

export type DeskCall = {
  id: string;
  childId: string;
  reason: CallReason;
  state: "open" | "sorted" | "collected" | "closed";
  sends: number;
  sentAgo: string;
  canCallAgainIn: number;
  answeredBy: string | null;
  answeredAgo: string | null;
  line: string;
  nobody: boolean;
};

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? "That didn't work.");
  return json;
}

const small = "rounded-md border border-sep px-2 py-1 text-xs text-ink hover:bg-hover disabled:opacity-50";

/**
 * Calling one child's grown-ups, in the register row. Everything about who was
 * reached comes back from the server; this only shows it.
 */
export function CallControls({
  sessionId,
  childId,
  code,
  call,
  onDone,
  onError,
}: {
  sessionId: string;
  childId: string;
  code: string;
  call: DeskCall | undefined;
  onDone: (message: string, nobody: boolean) => void;
  onError: (message: string) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = call?.state === "open" ? call : undefined;

  async function callFor(reason: CallReason) {
    setBusy(true);
    try {
      const result = await send(`/api/checkin/${sessionId}/calls`, "POST", { childId, reason });
      setChoosing(false);
      onDone(result.nobody ? `${result.line} The code is ${code}.` : result.line, result.nobody);
    } catch (error) {
      onError(error instanceof Error ? error.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  async function sorted() {
    if (!open) return;
    setBusy(true);
    try {
      await send(`/api/checkin/${sessionId}/calls/${open.id}`, "DELETE");
      onDone("Taken off the screen.", false);
    } catch (error) {
      onError(error instanceof Error ? error.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="mt-1 block space-y-1">
      {open && (
        <span className="block text-xs">
          <span className={open.nobody ? "font-medium text-amber-700 dark:text-amber-300" : "text-sec"}>
            Called {open.sentAgo}
            {open.sends > 1 ? ` (${open.sends} times)` : ""} — {REASON_BUTTONS[open.reason].toLowerCase()}. {open.line}
          </span>
          {open.answeredBy && (
            <span className="block font-medium text-accent">
              {open.answeredBy} is on the way ({open.answeredAgo}).
            </span>
          )}
        </span>
      )}
      {choosing ? (
        <span className="flex flex-wrap items-center gap-1">
          {CALL_REASONS.map((reason) => (
            <button key={reason} type="button" disabled={busy} className={small} onClick={() => void callFor(reason)}>
              {REASON_BUTTONS[reason]}
            </button>
          ))}
          <button type="button" disabled={busy} className="px-1 text-xs text-ter hover:underline" onClick={() => setChoosing(false)}>
            Cancel
          </button>
        </span>
      ) : (
        <span className="flex flex-wrap gap-1">
          <button
            type="button"
            disabled={busy || (open !== undefined && open.canCallAgainIn > 0)}
            className={small}
            title={open && open.canCallAgainIn > 0 ? `You can call again in ${open.canCallAgainIn} seconds` : undefined}
            onClick={() => setChoosing(true)}
          >
            {open ? "Call again" : "Call a parent"}
          </button>
          {open && (
            <button type="button" disabled={busy} className={small} onClick={() => void sorted()}>
              Sorted
            </button>
          )}
        </span>
      )}
    </span>
  );
}
