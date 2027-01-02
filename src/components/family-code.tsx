"use client";

import { useState } from "react";

type Card = { household: string; children: string[]; code: string; qr: string };

/**
 * The QR code a family shows at the tablet, with a card to print and a way to
 * replace a code that's been lost or passed round.
 */
export function FamilyCode({ initial, church, desk = false }: { initial: Card; church: string; desk?: boolean }) {
  const [card, setCard] = useState(initial);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function replace() {
    const response = await fetch("/api/checkin/family", { method: "POST" });
    const json = await response.json().catch(() => ({}));
    setAsking(false);
    if (response.ok && json.card) {
      setCard(json.card);
      setMessage("Done. The old code doesn't work any more — throw away any card with it on.");
    } else setMessage(json.error ?? "That didn't work. Try again.");
  }

  return (
    <div className="mt-6">
      {!desk && (
        <p className="no-print text-sec">
          Show this to the tablet by the door to check your children in. It finds your family and
          nothing else.
        </p>
      )}
      {card.children.length === 0 && (
        <p className="no-print mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-ink">
          There are no children in your household on the church&apos;s records yet. The desk can add them.
        </p>
      )}
      <div
        className="mx-auto mt-6 flex w-[85.6mm] max-w-full flex-col items-center rounded-2xl border border-sep bg-white p-[4mm] text-center text-black print:mt-0 print:rounded-none"
        style={{ breakInside: "avoid" }}
      >
        <p className="text-[3mm] font-semibold uppercase tracking-wider">{church} · Family check-in</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- a generated data: URL, not a file to optimise */}
        <img src={card.qr} alt={`Check-in code for ${card.household}`} className="mt-[2mm] h-[40mm] w-[40mm]" />
        <p className="mt-[2mm] text-[3.5mm] font-semibold">{card.household}</p>
        {card.children.length > 0 && <p className="text-[3mm]">{card.children.join(", ")}</p>}
        <p className="mt-[1mm] font-mono text-[2.6mm] tracking-wider text-neutral-600">{card.code}</p>
      </div>
      <div className="no-print mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => window.print()} className="rounded-md border border-sep px-4 py-2 text-sm hover:bg-hover">
          Print a card
        </button>
        {!desk &&
          (asking ? (
            <span className="text-sm text-sec">
              Make a new code? The old one stops working.{" "}
              <button type="button" className="text-accent underline" onClick={() => void replace()}>
                Yes
              </button>{" "}
              ·{" "}
              <button type="button" className="underline" onClick={() => setAsking(false)}>
                No
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setAsking(true)} className="rounded-md border border-sep px-4 py-2 text-sm hover:bg-hover">
              Make a new code
            </button>
          ))}
      </div>
      {message && (
        <p role="status" className="no-print mt-4 text-center text-sm text-sec">
          {message}
        </p>
      )}
    </div>
  );
}
