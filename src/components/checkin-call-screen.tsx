"use client";

import { useEffect, useState } from "react";

type ScreenCall = { id: string; code: string; place: string; answered: boolean };

/**
 * Codes on a wall. Looks again every eight seconds; a call leaves the screen
 * when the desk marks it sorted, the child is collected or the room closes.
 * Never a child's name.
 */
export function CallScreen({ church }: { church: string }) {
  const [calls, setCalls] = useState<ScreenCall[] | null>(null);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const response = await fetch("/api/checkin/screen", { cache: "no-store" });
        if (!response.ok) throw new Error();
        const json = await response.json();
        if (alive) {
          setCalls(json.calls);
          setStale(false);
        }
      } catch {
        if (alive) setStale(true);
      }
    }
    void load();
    const timer = setInterval(() => void load(), 8_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black p-[4vmin] text-white">
      <div className="flex items-center justify-between text-[2.2vmin] text-white/50">
        <span>{church} · children&apos;s rooms</span>
        <button
          type="button"
          className="rounded border border-white/20 px-3 py-1 hover:bg-white/10"
          onClick={() => void document.documentElement.requestFullscreen?.()}
        >
          Full screen
        </button>
      </div>
      {calls && calls.length > 0 ? (
        <>
          <p className="mt-[3vmin] text-[3.2vmin] text-white/80">If your code is below, please come to the room shown.</p>
          <ul className="mt-[3vmin] grid flex-1 content-start gap-[2.5vmin] sm:grid-cols-2">
            {calls.map((call) => (
              <li key={call.id} className="rounded-[1.5vmin] border border-white/15 bg-white/5 px-[3vmin] py-[2.5vmin]">
                <span className="block font-mono text-[11vmin] leading-none font-bold tracking-[0.2em] text-amber-300">{call.code}</span>
                <span className="mt-[1.2vmin] block text-[3.6vmin] text-white">{call.place}</span>
                {call.answered && <span className="mt-[0.6vmin] block text-[2.4vmin] text-white/50">On the way</span>}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="m-auto text-[2.6vmin] text-white/30">{calls === null ? "Loading…" : "No calls"}</p>
      )}
      {stale && <p className="text-[2vmin] text-red-300">Can&apos;t reach the server — this may be out of date.</p>}
    </div>
  );
}
