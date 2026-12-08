"use client";

import { useState } from "react";

/** The one button on the unsubscribe page, and what it says once pressed. */
export function UnsubscribeButton({ token, alreadyOff }: { token: string; alreadyOff: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">(alreadyOff ? "done" : "idle");

  async function stop() {
    setState("busy");
    const response = await fetch(`/api/email/unsubscribe/${encodeURIComponent(token)}`, { method: "POST" }).catch(() => null);
    setState(response?.ok ? "done" : "failed");
  }

  if (state === "done") {
    return (
      <p className="rounded-md border border-sep px-3 py-2 text-sm text-ink" role="status">
        Done — you won&apos;t get the weekly email any more. You can turn it back on in your Settings.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={stop}
        disabled={state === "busy"}
        className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60"
      >
        {state === "busy" ? "Stopping…" : "Stop the weekly email"}
      </button>
      {state === "failed" && (
        <p className="text-sm text-red-600" role="alert">
          That didn&apos;t work. The link may be out of date — you can also turn it off in Settings.
        </p>
      )}
    </div>
  );
}
