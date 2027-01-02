"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LabelSheet } from "@/components/label-sheet";
import {
  IDLE_SECONDS,
  PHONE_DIGITS,
  type ChildChoice,
  type ChildLabel,
  type LabelStock,
  type PickupSlip,
} from "@/lib/checkin-kiosk";

type State = {
  name: string;
  church: string;
  labelStock: LabelStock;
  open: boolean;
  rooms: { id: string; name: string; room: string | null }[];
  callsOn: boolean;
};
type Child = { id: string; name: string; choice: ChildChoice };
type Family = { ticket: string; hello: string | null; children: Child[] };
type Done = {
  done: { name: string; where: string }[];
  failed: { name: string; reason: string }[];
  print: { labels: ChildLabel[]; slips: PickupSlip[] };
};
type Screen =
  | { kind: "loading" }
  | { kind: "setup" }
  | { kind: "start" }
  | { kind: "phone"; digits: string }
  | { kind: "camera" }
  | { kind: "families"; families: Family[] }
  | { kind: "family"; family: Family; picks: Record<string, string | null> }
  | { kind: "done"; family: Family; result: Done };

async function call<T>(path: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  try {
    const response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const json = await response.json().catch(() => ({}));
    if (response.ok) return { ok: true, data: json as T };
    return { ok: false, status: response.status, error: typeof json.error === "string" ? json.error : "Something went wrong. Please ask at the desk." };
  } catch {
    return { ok: false, status: 0, error: "The tablet has lost its connection. Please ask at the desk." };
  }
}

const big = "rounded-2xl px-6 py-5 text-xl font-semibold transition active:scale-[0.98] disabled:opacity-40";
const primary = `${big} bg-accent text-white`;
const secondary = `${big} border-2 border-sep bg-panel text-ink`;

/**
 * The tablet by the door. Full screen, no menus: a family scans their code or
 * types their phone number, picks who's coming in, and the printer beside it
 * prints the labels. Anything left on screen goes back to the start after a
 * minute, so the next family never sees the last one's children.
 */
export function CheckinKiosk() {
  const [state, setState] = useState<State | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<{ id: number; labels: ChildLabel[]; slips: PickupSlip[] } | null>(null);
  const lastTouch = useRef(0);

  const refresh = useCallback(async () => {
    const result = await call<State>("/api/kiosk");
    if (result.ok) {
      setState(result.data);
      setScreen((current) => (current.kind === "loading" || current.kind === "setup" ? { kind: "start" } : current));
    } else if (result.status === 401 || result.status === 404) {
      setState(null);
      setScreen({ kind: "setup" });
    }
  }, []);

  // The start screen keeps itself current — rooms opening and closing, the
  // tablet being signed out from admin — by asking every minute.
  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      if (!cancelled) void refresh();
    };
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [refresh]);

  const home = useCallback(() => {
    setScreen({ kind: "start" });
    setError(null);
  }, []);

  // Back to the start after a minute with nobody touching it.
  useEffect(() => {
    if (screen.kind === "start" || screen.kind === "setup" || screen.kind === "loading") return;
    lastTouch.current = Date.now();
    const touched = () => {
      lastTouch.current = Date.now();
    };
    window.addEventListener("pointerdown", touched);
    window.addEventListener("keydown", touched);
    const limit = (screen.kind === "done" ? 20 : IDLE_SECONDS) * 1000;
    const timer = window.setInterval(() => {
      if (Date.now() - lastTouch.current > limit) home();
    }, 1000);
    return () => {
      window.removeEventListener("pointerdown", touched);
      window.removeEventListener("keydown", touched);
      window.clearInterval(timer);
    };
  }, [screen.kind, home]);

  // Printing happens once the labels are on the page.
  useEffect(() => {
    if (!job) return;
    const frame = window.requestAnimationFrame(() => window.setTimeout(() => window.print(), 50));
    return () => window.cancelAnimationFrame(frame);
  }, [job]);

  const found = useCallback((families: Family[]) => {
    setError(null);
    setScreen(families.length === 1 ? { kind: "family", family: families[0], picks: {} } : { kind: "families", families });
  }, []);

  const lookup = useCallback(
    async (body: { scan: string } | { phone: string }) => {
      if (busy) return;
      setBusy(true);
      const result = await call<{ families: Family[] }>("/api/kiosk/lookup", body);
      setBusy(false);
      if (result.ok) found(result.data.families);
      else {
        setError(result.error);
        if (result.status === 401) void refresh();
      }
    },
    [busy, found, refresh],
  );

  // A handheld scanner types the code and presses Enter, faster than a person.
  useEffect(() => {
    if (screen.kind !== "start") return;
    let buffer = "";
    let last = 0;
    const onKey = (event: KeyboardEvent) => {
      const now = Date.now();
      if (now - last > 120) buffer = "";
      last = now;
      if (event.key === "Enter") {
        if (buffer.length >= 10) void lookup({ scan: buffer });
        buffer = "";
      } else if (event.key.length === 1) {
        buffer = (buffer + event.key).slice(-200);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen.kind, lookup]);

  async function checkIn(family: Family, picks: Record<string, string | null>) {
    const chosen = Object.entries(picks)
      .filter((entry): entry is [string, string] => Boolean(entry[1]))
      .map(([childId, sessionId]) => ({ childId, sessionId }));
    if (chosen.length === 0 || busy) return;
    setBusy(true);
    const result = await call<Done>("/api/kiosk/checkin", { ticket: family.ticket, picks: chosen });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      if (result.status === 409 && /start again/i.test(result.error)) home();
      return;
    }
    setError(null);
    setScreen({ kind: "done", family, result: result.data });
    if (result.data.print.labels.length > 0) setJob({ id: Date.now(), ...result.data.print });
  }

  async function reprint(family: Family, childId: string) {
    setBusy(true);
    const result = await call<{ labels: ChildLabel[] }>("/api/kiosk/reprint", { ticket: family.ticket, childId });
    setBusy(false);
    if (result.ok) setJob({ id: Date.now(), labels: result.data.labels, slips: [] });
    else setError(result.error);
  }

  const church = state?.church ?? "";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg text-ink">
      <header className="flex items-center justify-between border-b border-sep px-6 py-4">
        <span className="text-lg font-semibold">{church || "Check-in"}</span>
        <span className="text-sm text-sec">{state ? `Check-in · ${state.name}` : ""}</span>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-8">
        {error && (
          <p role="alert" className="mb-6 w-full max-w-xl rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-4 text-center text-lg">
            {error}
          </p>
        )}

        {screen.kind === "loading" && <p className="text-lg text-sec">Getting ready…</p>}

        {screen.kind === "setup" && <Setup onDone={refresh} />}

        {screen.kind === "start" && state && !state.open && (
          <div className="max-w-xl text-center">
            <h1 className="text-3xl font-semibold">Check-in isn&apos;t open right now</h1>
            <p className="mt-3 text-lg text-sec">It opens when the rooms do. Please ask at the desk.</p>
            <SignOut onDone={refresh} />
          </div>
        )}

        {screen.kind === "start" && state?.open && (
          <div className="w-full max-w-xl text-center">
            <h1 className="text-4xl font-semibold">Welcome!</h1>
            <p className="mt-3 text-xl text-sec">Check your children in here.</p>
            <div className="mt-10 grid gap-4">
              <button type="button" className={primary} onClick={() => setScreen({ kind: "camera" })}>
                Scan my family code
              </button>
              <button type="button" className={secondary} onClick={() => setScreen({ kind: "phone", digits: "" })}>
                Use my phone number
              </button>
            </div>
            <p className="mt-8 text-base text-sec">
              Your family code is in the app, under your profile. No code or number? The desk will
              check you in.
            </p>
            <p className="mt-2 text-sm text-ter">
              Open today: {state.rooms.map((room) => (room.room ? `${room.name} (${room.room})` : room.name)).join(", ")}
            </p>
          </div>
        )}

        {screen.kind === "phone" && (
          <Keypad
            digits={screen.digits}
            busy={busy}
            onChange={(digits) => setScreen({ kind: "phone", digits })}
            onGo={() => void lookup({ phone: screen.digits })}
            onCancel={home}
          />
        )}

        {screen.kind === "camera" && (
          <Camera
            onCode={(text) => void lookup({ scan: text })}
            onError={(message) => {
              setError(message);
              setScreen({ kind: "start" });
            }}
            onCancel={home}
          />
        )}

        {screen.kind === "families" && (
          <div className="w-full max-w-xl">
            <h1 className="text-center text-3xl font-semibold">Which family?</h1>
            <ul className="mt-8 grid gap-3">
              {screen.families.map((family) => (
                <li key={family.ticket}>
                  <button
                    type="button"
                    className={`${secondary} w-full text-left`}
                    onClick={() => setScreen({ kind: "family", family, picks: {} })}
                  >
                    {family.children.map((child) => child.name).join(", ")}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className={`${secondary} mt-6 w-full`} onClick={home}>
              Start again
            </button>
          </div>
        )}

        {screen.kind === "family" && (
          <FamilyPicker
            family={screen.family}
            picks={screen.picks}
            busy={busy}
            onPicks={(picks) => setScreen({ ...screen, picks })}
            onCheckIn={() => void checkIn(screen.family, screen.picks)}
            onReprint={(childId) => void reprint(screen.family, childId)}
            onCancel={home}
          />
        )}

        {screen.kind === "done" && (
          <div className="w-full max-w-xl text-center">
            <h1 className="text-4xl font-semibold">
              {screen.result.done.length > 0 ? `All done${screen.family.hello ? `, ${screen.family.hello}` : ""}!` : "Please ask at the desk"}
            </h1>
            {screen.result.done.length > 0 && (
              <ul className="mt-8 space-y-2 text-xl">
                {screen.result.done.map((child) => (
                  <li key={child.name}>
                    <strong>{child.name}</strong> <span className="text-sec">→ {child.where}</span>
                  </li>
                ))}
              </ul>
            )}
            {screen.result.failed.length > 0 && (
              <ul className="mt-6 space-y-2 text-lg">
                {screen.result.failed.map((child) => (
                  <li key={child.name}>
                    <strong>{child.name}</strong>: <span className="text-sec">{child.reason}</span>
                  </li>
                ))}
              </ul>
            )}
            {screen.result.done.length > 0 && (
              <p className="mt-8 text-lg text-sec">
                Your labels are printing. Put each name label on its child, and keep the collection
                slip: you&apos;ll need it to collect them.
              </p>
            )}
            <div className="mt-10 grid gap-3 sm:grid-cols-2">
              {screen.result.print.labels.length > 0 && (
                <button type="button" className={secondary} onClick={() => setJob({ id: Date.now(), ...screen.result.print })}>
                  Print again
                </button>
              )}
              <button type="button" className={primary} onClick={home}>
                Finish
              </button>
            </div>
          </div>
        )}
      </main>

      {job && state && <LabelSheet key={job.id} stock={state.labelStock} church={church} labels={job.labels} slips={job.slips} />}
    </div>
  );
}

function Setup({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await call<{ name: string }>("/api/kiosk/setup", { code });
    setBusy(false);
    if (result.ok) onDone();
    else setMessage(result.error);
  }
  return (
    <form onSubmit={submit} className="w-full max-w-md text-center">
      <h1 className="text-3xl font-semibold">Set up this tablet</h1>
      <p className="mt-3 text-lg text-sec">
        Whoever runs check-in makes a setup code under Admin → Check-in → Tablets at the door. Type
        it here.
      </p>
      <input
        value={code}
        onChange={(event) => setCode(event.target.value)}
        aria-label="Setup code"
        placeholder="ABCD-EFGH"
        autoCapitalize="characters"
        autoComplete="off"
        className="mt-8 w-full rounded-xl border-2 border-sep bg-panel px-5 py-4 text-center font-mono text-3xl tracking-widest"
      />
      {message && <p role="alert" className="mt-4 text-lg text-amber-600">{message}</p>}
      <button type="submit" disabled={busy || code.trim().length < 8} className={`${primary} mt-6 w-full`}>
        Set up
      </button>
    </form>
  );
}

function SignOut({ onDone }: { onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  async function signOut() {
    await fetch("/api/kiosk", { method: "DELETE" });
    onDone();
  }
  return asking ? (
    <p className="mt-12 text-sm text-sec">
      Stop using this tablet for check-in?{" "}
      <button type="button" className="underline" onClick={() => void signOut()}>
        Yes, sign it out
      </button>{" "}
      ·{" "}
      <button type="button" className="underline" onClick={() => setAsking(false)}>
        No
      </button>
    </p>
  ) : (
    <button type="button" className="mt-12 text-sm text-ter underline" onClick={() => setAsking(true)}>
      Sign this tablet out
    </button>
  );
}

function Keypad({
  digits,
  busy,
  onChange,
  onGo,
  onCancel,
}: {
  digits: string;
  busy: boolean;
  onChange: (digits: string) => void;
  onGo: () => void;
  onCancel: () => void;
}) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "+"];
  const press = (key: string) => {
    if (key === "⌫") onChange(digits.slice(0, -1));
    else if (key === "+") onChange(digits.length === 0 ? "+" : digits);
    else if (digits.replace(/\D/g, "").length < 15) onChange(digits + key);
  };
  const enough = digits.replace(/\D/g, "").length >= PHONE_DIGITS;
  return (
    <div className="w-full max-w-sm text-center">
      <h1 className="text-3xl font-semibold">Your phone number</h1>
      <p className="mt-2 text-base text-sec">The one you gave the church in the app.</p>
      <output aria-live="polite" className="mt-6 block min-h-16 rounded-xl border-2 border-sep bg-panel px-4 py-3 font-mono text-3xl tracking-wider">
        {digits || <span className="text-ter">07700 900000</span>}
      </output>
      <div className="mt-5 grid grid-cols-3 gap-3">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            aria-label={key === "⌫" ? "Delete" : key}
            className="rounded-2xl border-2 border-sep bg-panel py-5 text-3xl font-semibold active:bg-hover"
            onClick={() => press(key)}
          >
            {key}
          </button>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" className={secondary} onClick={onCancel}>
          Back
        </button>
        <button type="button" className={primary} disabled={!enough || busy} onClick={onGo}>
          Find us
        </button>
      </div>
    </div>
  );
}

type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue?: string }[]> };

function Camera({ onCode, onError, onCancel }: { onCode: (text: string) => void; onError: (message: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const handlers = useRef({ onCode, onError });
  useEffect(() => {
    handlers.current = { onCode, onError };
  });

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
        const element = video.current;
        if (!element || stopped) return;
        element.srcObject = stream;
        await element.play();
        // The browser's own reader where there is one (Chrome, Android);
        // a JavaScript one elsewhere (Safari on an iPad).
        const Native = (window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => Detector }).BarcodeDetector;
        const detector = Native ? new Native({ formats: ["qr_code"] }) : null;
        const jsQR = detector ? null : (await import("jsqr")).default;
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        const tick = async () => {
          if (stopped) return;
          if (element.readyState >= 2 && element.videoWidth > 0) {
            let text: string | null = null;
            if (detector) {
              const codes = await detector.detect(element).catch(() => []);
              text = codes[0]?.rawValue ?? null;
            } else if (jsQR && context) {
              const scale = Math.min(1, 640 / element.videoWidth);
              canvas.width = Math.round(element.videoWidth * scale);
              canvas.height = Math.round(element.videoHeight * scale);
              context.drawImage(element, 0, 0, canvas.width, canvas.height);
              const image = context.getImageData(0, 0, canvas.width, canvas.height);
              text = jsQR(image.data, image.width, image.height)?.data ?? null;
            }
            if (text && !stopped) {
              stopped = true;
              handlers.current.onCode(text);
              return;
            }
          }
          timer = window.setTimeout(() => void tick(), 200);
        };
        void tick();
      } catch {
        if (!stopped) handlers.current.onError("The camera isn't available. Please use your phone number, or ask at the desk.");
      }
    })();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <div className="w-full max-w-xl text-center">
      <h1 className="text-3xl font-semibold">Hold your code up to the camera</h1>
      <div className="relative mx-auto mt-6 aspect-square w-full max-w-md overflow-hidden rounded-3xl border-4 border-accent bg-black">
        <video ref={video} muted playsInline className="h-full w-full -scale-x-100 object-cover" />
      </div>
      <button type="button" className={`${secondary} mt-6 w-full`} onClick={onCancel}>
        Back
      </button>
    </div>
  );
}

function FamilyPicker({
  family,
  picks,
  busy,
  onPicks,
  onCheckIn,
  onReprint,
  onCancel,
}: {
  family: Family;
  picks: Record<string, string | null>;
  busy: boolean;
  onPicks: (picks: Record<string, string | null>) => void;
  onCheckIn: () => void;
  onReprint: (childId: string) => void;
  onCancel: () => void;
}) {
  const chosen = Object.values(picks).filter(Boolean).length;
  const unsure = Object.entries(picks).some(([, room]) => room === null);
  return (
    <div className="w-full max-w-2xl">
      <h1 className="text-center text-3xl font-semibold">{family.hello ? `Hello, ${family.hello}!` : "Hello!"} Who&apos;s coming in?</h1>
      <p className="mt-2 text-center text-lg text-sec">Tap each child who&apos;s here today.</p>
      <ul className="mt-8 grid gap-3">
        {family.children.map((child) => {
          const choice = child.choice;
          if (choice.state === "in") {
            return (
              <li key={child.id} className="flex items-center justify-between gap-4 rounded-2xl border-2 border-sep bg-panel px-6 py-5">
                <span className="text-xl">
                  <strong>{child.name}</strong> <span className="text-sec">is in {choice.where}</span>
                </span>
                <button type="button" disabled={busy} className="rounded-xl border-2 border-sep px-4 py-2 text-base" onClick={() => onReprint(child.id)}>
                  Print their label again
                </button>
              </li>
            );
          }
          if (choice.state === "none") {
            return (
              <li key={child.id} className="rounded-2xl border-2 border-dashed border-sep px-6 py-5">
                <strong className="text-xl">{child.name}</strong>
                <p className="mt-1 text-base text-sec">{choice.reason}</p>
              </li>
            );
          }
          const selected = child.id in picks;
          return (
            <li key={child.id} className={`rounded-2xl border-2 px-6 py-5 ${selected ? "border-accent bg-accent-soft" : "border-sep bg-panel"}`}>
              <button
                type="button"
                aria-pressed={selected}
                className="flex w-full items-center justify-between text-left text-2xl font-semibold"
                onClick={() => {
                  const next = { ...picks };
                  if (selected) delete next[child.id];
                  else next[child.id] = choice.pick;
                  onPicks(next);
                }}
              >
                <span>{child.name}</span>
                <span aria-hidden="true" className={`flex h-10 w-10 items-center justify-center rounded-full border-2 ${selected ? "border-accent bg-accent text-white" : "border-sep"}`}>
                  {selected ? "✓" : ""}
                </span>
              </button>
              {selected && choice.rooms.length > 1 && (
                <div className="mt-4">
                  <p className="text-base text-sec">Which room?</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {choice.rooms.map((room) => (
                      <button
                        key={room.id}
                        type="button"
                        aria-pressed={picks[child.id] === room.id}
                        className={`rounded-xl border-2 px-4 py-3 text-lg ${picks[child.id] === room.id ? "border-accent bg-accent text-white" : "border-sep bg-panel"}`}
                        onClick={() => onPicks({ ...picks, [child.id]: room.id })}
                      >
                        {room.name}
                        {room.room ? ` · ${room.room}` : ""}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {selected && choice.rooms.length === 1 && (
                <p className="mt-2 text-base text-sec">
                  → {choice.rooms[0].name}
                  {choice.rooms[0].room ? `, ${choice.rooms[0].room}` : ""}
                  {choice.rooms[0].note ? ` · ${choice.rooms[0].note}` : ""}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <button type="button" className={secondary} onClick={onCancel}>
          Not you? Start again
        </button>
        <button type="button" className={primary} disabled={busy || chosen === 0 || unsure} onClick={onCheckIn}>
          {unsure ? "Choose a room" : chosen === 0 ? "Check in" : `Check in ${chosen === 1 ? "1 child" : `${chosen} children`}`}
        </button>
      </div>
    </div>
  );
}
