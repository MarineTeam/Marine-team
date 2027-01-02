"use client";

import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { LABEL_STOCKS, pageCss, type ChildLabel, type LabelStock, type PickupSlip } from "@/lib/checkin-kiosk";

/**
 * Check-in labels, laid out for a label printer: each label is a page of the
 * stock's exact size, so the printer feeds one label per page. Rendered into
 * the body and shown only in print, where everything else on the page is
 * hidden. Black on white, in millimetres scaled to the label's size, so the
 * same layout reads on a small address label and a large shipping one.
 *
 * In Chrome started with `--kiosk-printing`, `window.print()` sends this to
 * the default printer with no dialog.
 */
export function LabelSheet({
  stock,
  church,
  labels,
  slips,
}: {
  stock: LabelStock;
  church: string;
  labels: ChildLabel[];
  slips: PickupSlip[];
}) {
  if (typeof document === "undefined") return null;
  const { width, height } = LABEL_STOCKS[stock];
  // Text scales with the label, by whichever of its height and width is
  // tighter: a tall label doesn't get text too wide to fit across it.
  const base = Math.min(height, width / 2.1);
  const mm = (share: number) => `${(base * share).toFixed(2)}mm`;
  const page: CSSProperties = {
    width: `${width}mm`,
    height: `${height}mm`,
    padding: mm(0.07),
    boxSizing: "border-box",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    breakAfter: "page",
    color: "#000",
    background: "#fff",
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    lineHeight: 1.1,
  };
  const row: CSSProperties = { display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: mm(0.06) };
  const clip: CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 };
  const code: CSSProperties = { fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontWeight: 800, letterSpacing: "0.08em" };

  return createPortal(
    <div className="label-sheet" aria-hidden="true">
      <style>{`${pageCss(stock)}
.label-sheet { display: none; }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  body > *:not(.label-sheet) { display: none !important; }
  .label-sheet { display: block !important; }
}`}</style>
      {labels.map((label, index) => (
        <div key={`label-${index}`} style={page}>
          <div style={row}>
            <span style={{ ...clip, fontSize: mm(0.3), fontWeight: 800 }}>{label.name}</span>
            <span style={{ ...code, fontSize: mm(0.19) }}>{label.code}</span>
          </div>
          <div style={row}>
            <span style={{ ...clip, fontSize: mm(0.11) }}>{label.where}</span>
            <span style={{ fontSize: mm(0.09), whiteSpace: "nowrap" }}>{label.date}</span>
          </div>
          <div style={{ ...clip, fontSize: mm(0.1), fontWeight: 800, minHeight: mm(0.12) }}>
            {label.flag ? (
              <span style={{ background: "#000", color: "#fff", padding: `0 ${mm(0.04)}` }}>✚ Medical note: see the register</span>
            ) : null}
          </div>
        </div>
      ))}
      {slips.map((slip, index) => (
        <div key={`slip-${index}`} style={page}>
          <div style={row}>
            <span style={{ fontSize: mm(0.09), fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap", flexShrink: 0 }}>
              Collection slip
            </span>
            <span style={{ ...clip, fontSize: mm(0.08) }}>{church}</span>
          </div>
          <div style={row}>
            <span style={{ ...code, fontSize: mm(0.28) }}>{slip.code}</span>
            <span style={{ ...clip, fontSize: mm(0.12), fontWeight: 700 }}>{slip.names.join(", ")}</span>
          </div>
          <div style={{ ...clip, fontSize: mm(0.085) }}>
            {slip.where} · {slip.date}
          </div>
          <div style={{ fontSize: mm(0.075) }}>
            Bring this to collect them.{slip.screen ? " If we need you, this code goes up on the screen." : ""}
          </div>
        </div>
      ))}
    </div>,
    document.body,
  );
}
