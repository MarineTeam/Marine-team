"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Opens a checkout for a held place and goes to it. */
export function PayButton({ token, label }: { token: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/events/pay/${token}`, { method: "POST" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || typeof body.url !== "string") {
        throw new Error(body.error ?? "Couldn't open the payment page.");
      }
      window.location.assign(body.url);
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't open the payment page.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        onClick={pay}
        disabled={busy}
        className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60"
      >
        {busy ? "Opening the payment page…" : label}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

/**
 * Re-reads the page for a little while after somebody comes back from paying.
 *
 * The processor tells this app about a payment separately from sending the
 * person back, and the person usually arrives first. A few seconds' polling
 * covers the gap; after that the page says to check back rather than
 * spinning for ever.
 */
export function WaitForPayment() {
  const router = useRouter();
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (tries >= 10) return;
    const timer = setTimeout(() => {
      router.refresh();
      setTries((count) => count + 1);
    }, 2000);
    return () => clearTimeout(timer);
  }, [tries, router]);

  return (
    <p className="text-sm text-sec">
      {tries >= 10
        ? "This is taking longer than usual. Your payment is safe — check this page again in a few minutes."
        : "Confirming your payment…"}
    </p>
  );
}
