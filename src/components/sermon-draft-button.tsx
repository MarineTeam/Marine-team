"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Asks for a draft and refreshes the page, which then shows it as drafting. */
export function SermonDraftButton({ videoId, label }: { videoId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function draft() {
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/admin/sermon-drafts/${videoId}`, { method: "POST" });
    setBusy(false);
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setError(typeof body?.error === "string" ? body.error : "That didn't work.");
      return;
    }
    router.push(`/admin/sermon-drafts/${videoId}`);
  }

  return (
    <span className="flex items-center gap-2">
      {error && <span className="text-xs text-red-600">{error}</span>}
      <button type="button" onClick={draft} disabled={busy} className="text-sm text-accent hover:underline disabled:opacity-50">
        {busy ? "Asking…" : label}
      </button>
    </span>
  );
}
