"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ElectionResult, ResolutionResult } from "@/lib/meetings";

type Motion = {
  id: string;
  title: string;
  text: string | null;
  kind: "RESOLUTION" | "ELECTION";
  candidates: string[];
  seats: number;
  threshold: "SIMPLE" | "TWO_THIRDS";
  status: "DRAFT" | "OPEN" | "CLOSED";
  result: ResolutionResult | ElectionResult | null;
  line: string | null;
  voted: boolean;
  forOthers: { personId: string; name: string; voted: boolean; present: boolean }[];
};

type Me = {
  personId: string;
  status: "PRESENT" | "APOLOGIES" | null;
  proxyGivenTo: string | null;
  proxiesHeld: { personId: string; name: string; present: boolean }[];
} | null;

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? "That didn't work. Try again.");
  return json;
}

/**
 * A member's part in a meeting: apologies and a proxy beforehand, a ballot
 * for each open motion on the night (and one for each member whose proxy
 * they hold), and the results once each vote closes.
 */
export function MeetingView({
  slug,
  started,
  maxProxies,
  me,
  choices,
  motions,
}: {
  slug: string;
  started: boolean;
  maxProxies: number;
  me: Me;
  choices: { personId: string; name: string }[];
  motions: Motion[];
}) {
  const router = useRouter();

  // On the night, motions open and close while people watch: look again
  // every so often rather than asking everybody to reload.
  useEffect(() => {
    if (!started) return;
    const timer = setInterval(() => router.refresh(), 15_000);
    return () => clearInterval(timer);
  }, [started, router]);

  return (
    <div className="space-y-6">
      {me && !started && <Beforehand slug={slug} me={me} maxProxies={maxProxies} choices={choices} />}
      {me && me.proxiesHeld.length > 0 && (
        <p className="text-sm text-sec">
          You&apos;re voting for {me.proxiesHeld.map((held) => held.name).join(" and ")} as well as yourself.
        </p>
      )}

      {motions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Votes</h2>
          {motions.map((motion) => (
            <MotionCard key={motion.id} slug={slug} motion={motion} canVote={me !== null} />
          ))}
        </section>
      )}
      {started && motions.every((motion) => motion.status !== "OPEN") && (
        <p className="text-xs text-ter">When a vote opens it will appear here.</p>
      )}
    </div>
  );
}

function Beforehand({
  slug,
  me,
  maxProxies,
  choices,
}: {
  slug: string;
  me: NonNullable<Me>;
  maxProxies: number;
  choices: { personId: string; name: string }[];
}) {
  const router = useRouter();
  const [holder, setHolder] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(url: string, method: string, body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      await send(url, method, body);
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border border-sep p-4">
      <h2 className="text-sm font-semibold text-ink">Can&apos;t come?</h2>
      {me.status === "APOLOGIES" ? (
        <p className="text-sm text-ink">
          Your apologies have been sent.{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => act(`/api/meetings/${slug}/apologies`, "DELETE")}
            className="text-sec underline hover:text-ink"
          >
            I can come after all
          </button>
        </p>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => act(`/api/meetings/${slug}/apologies`, "POST")}
          className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover"
        >
          Send my apologies
        </button>
      )}

      {maxProxies > 0 &&
        (me.proxyGivenTo ? (
          <p className="text-sm text-ink">
            {me.proxyGivenTo} will vote for you.{" "}
            <button
              type="button"
              disabled={busy}
              onClick={() => act(`/api/meetings/${slug}/proxy`, "DELETE")}
              className="text-sec underline hover:text-ink"
            >
              Take it back
            </button>
          </p>
        ) : (
          me.proxiesHeld.length === 0 && (
            <div className="space-y-1">
              <label htmlFor="proxy-holder" className="block text-sm text-sec">
                Ask another member to vote for you
              </label>
              <div className="flex gap-2">
                <select
                  id="proxy-holder"
                  value={holder}
                  onChange={(event) => setHolder(event.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-sep bg-transparent px-2 py-1.5 text-sm text-ink"
                >
                  <option value="">Choose somebody…</option>
                  {choices.map((choice) => (
                    <option key={choice.personId} value={choice.personId}>
                      {choice.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !holder}
                  onClick={() => act(`/api/meetings/${slug}/proxy`, "PUT", { holderId: holder })}
                  className="btn-primary rounded-md px-3 py-1.5 text-sm"
                >
                  Ask them
                </button>
              </div>
              <p className="text-xs text-ter">Tell them how you&apos;d like them to vote. They vote for you only if you don&apos;t come.</p>
            </div>
          )
        ))}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

function MotionCard({ slug, motion, canVote }: { slug: string; motion: Motion; canVote: boolean }) {
  return (
    <article className="space-y-3 rounded-lg border border-sep p-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">{motion.title}</h3>
        {motion.text && <p className="mt-1 text-sm whitespace-pre-line text-sec">{motion.text}</p>}
        {motion.kind === "ELECTION" && (
          <p className="mt-1 text-xs text-ter">
            {motion.seats === 1 ? "One to be elected." : `${motion.seats} to be elected — choose up to ${motion.seats}.`}
          </p>
        )}
        {motion.kind === "RESOLUTION" && motion.threshold === "TWO_THIRDS" && (
          <p className="mt-1 text-xs text-ter">Needs two thirds of those voting for or against.</p>
        )}
      </div>

      {motion.status === "OPEN" && canVote && (
        <div className="space-y-3">
          <Ballot slug={slug} motion={motion} forPerson={null} voted={motion.voted} />
          {motion.forOthers.map((other) => (
            <Ballot
              key={other.personId}
              slug={slug}
              motion={motion}
              forPerson={other}
              voted={other.voted}
            />
          ))}
        </div>
      )}
      {motion.status === "OPEN" && !canVote && <p className="text-sm text-sec">Voting is open.</p>}

      {motion.status === "CLOSED" && motion.result && <Result result={motion.result} line={motion.line} />}
    </article>
  );
}

function Ballot({
  slug,
  motion,
  forPerson,
  voted,
}: {
  slug: string;
  motion: Motion;
  forPerson: { personId: string; name: string; present: boolean } | null;
  voted: boolean;
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const whose = forPerson ? `For ${forPerson.name} (their proxy)` : "Your vote";

  if (voted) {
    return (
      <p className="text-sm text-ink">
        <span className="font-medium">{whose}:</span> in. Nobody can see how it was cast.
      </p>
    );
  }
  if (forPerson?.present) {
    return (
      <p className="text-sm text-sec">
        {forPerson.name} is here, so they vote for themselves.
      </p>
    );
  }

  async function cast(answers: string[]) {
    setBusy(true);
    setError(null);
    try {
      await send(`/api/meetings/${slug}/motions/${motion.id}/vote`, "POST", {
        answers,
        forPersonId: forPerson?.personId ?? null,
      });
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-sec">{whose}</p>
      {motion.kind === "RESOLUTION" ? (
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["FOR", "For"],
              ["AGAINST", "Against"],
              ["ABSTAIN", "Abstain"],
            ] as const
          ).map(([answer, label]) => (
            <button
              key={answer}
              type="button"
              disabled={busy}
              onClick={() => cast([answer])}
              className={
                answer === "FOR"
                  ? "btn-primary rounded-md px-4 py-1.5 text-sm"
                  : "rounded-md border border-sep px-4 py-1.5 text-sm text-ink hover:bg-hover"
              }
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <ul className="space-y-1">
            {motion.candidates.map((candidate) => {
              const checked = chosen.includes(candidate);
              return (
                <li key={candidate}>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && chosen.length >= motion.seats}
                      onChange={() =>
                        setChosen(checked ? chosen.filter((name) => name !== candidate) : [...chosen, candidate])
                      }
                    />
                    {candidate}
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || chosen.length === 0}
              onClick={() => cast(chosen)}
              className="btn-primary rounded-md px-4 py-1.5 text-sm"
            >
              Vote
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => cast(["ABSTAIN"])}
              className="rounded-md border border-sep px-4 py-1.5 text-sm text-ink hover:bg-hover"
            >
              Abstain
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

function Result({ result, line }: { result: ResolutionResult | ElectionResult; line: string | null }) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium text-ink">{line}</p>
      {result.kind === "ELECTION" && (
        <ul className="text-sm text-sec">
          {result.ranked.map((row) => (
            <li key={row.candidate}>
              {row.candidate}: {row.votes}
              {row.elected ? " — elected" : ""}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-ter">Online and in the room together.</p>
    </div>
  );
}
