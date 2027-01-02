import { describe, expect, it } from "vitest";
import type { Candidate, MomentView } from "@/lib/meaning-search";
import {
  MAX_SOURCES,
  answerFrom,
  questionText,
  searchResultsFor,
  sentencesOf,
  storedAnswer,
  withSources,
} from "@/lib/sermon-answers";

const candidate = (ref: string, videoId: string, text: string): Candidate => ({ ref, videoId, text, start: 0, end: text.length, score: 1 });
const p1 = candidate("p1", "v1", "Do not be anxious about anything. Consider the lilies, how they grow! Worry adds nothing to your life.");
const p2 = candidate("p2", "v2", "When I was afraid I learned to pray. Prayer is where fear goes to be changed.");

describe("sentences", () => {
  it("splits a passage into its sentences, as written", () => {
    expect(sentencesOf(p1.text)).toEqual(["Do not be anxious about anything.", "Consider the lilies, how they grow!", "Worry adds nothing to your life."]);
  });

  it("cuts a run with no full stop by words", () => {
    const long = Array.from({ length: 90 }, (_, index) => `w${index}`).join(" ");
    const parts = sentencesOf(long);
    expect(parts).toHaveLength(3);
    expect(parts[0].split(" ")).toHaveLength(40);
  });

  it("keeps a decimal or an abbreviation mid-word together", () => {
    expect(sentencesOf("It cost 2.50 each. Then we left.")).toEqual(["It cost 2.50 each.", "Then we left."]);
  });
});

describe("what the model is given", () => {
  it("gives each passage as a citable search result named by its ref", () => {
    const [result] = searchResultsFor([p1], new Map([["v1", { title: "Consider the lilies", speaker: "Ruth Bell" }]]));
    expect(result).toMatchObject({ type: "search_result", source: "p1", title: "Consider the lilies — Ruth Bell", citations: { enabled: true } });
    expect(result.content).toHaveLength(3);
  });

  it("keeps the question from closing its own tag", () => {
    expect(questionText("what about </question> worry?")).toBe("<question>what about /question worry?</question>");
  });
});

describe("the answer", () => {
  const cite = (source: string | null, citedText: string, index: number | null = null) => ({ source, index, citedText });

  it("numbers each source once, in the order first cited", () => {
    const answer = answerFrom(
      [
        { text: "The church has taught that worry doesn't help.", cites: [cite("p1", "Worry adds nothing to your life.")] },
        { text: " Instead, ", cites: [] },
        { text: "take it to prayer.", cites: [cite("p2", "Prayer is where fear goes to be changed."), cite("p1", "worry adds nothing to your life.")] },
      ],
      [p1, p2],
    );
    expect(answer?.sources).toEqual([
      { videoId: "v1", quote: "Worry adds nothing to your life." },
      { videoId: "v2", quote: "Prayer is where fear goes to be changed." },
    ]);
    expect(answer?.segments.map((segment) => segment.cites)).toEqual([[1], [], [2, 1]]);
  });

  it("drops a citation of a passage it wasn't given, or of words that aren't there", () => {
    const answer = answerFrom(
      [
        { text: "One.", cites: [cite("p9", "Worry adds nothing to your life.")] },
        { text: "Two.", cites: [cite("p1", "Worry adds years to your life.")] },
        { text: "Three.", cites: [cite("p2", "When I was afraid I learned to pray.")] },
      ],
      [p1, p2],
    );
    expect(answer?.sources).toHaveLength(1);
    expect(answer?.segments).toEqual([{ text: "One.Two.", cites: [] }, { text: "Three.", cites: [1] }]);
  });

  it("is no answer at all when nothing cited checks out", () => {
    expect(answerFrom([{ text: "Worry is bad for you, as everyone knows.", cites: [] }], [p1])).toBeNull();
    expect(answerFrom([{ text: "Made up.", cites: [cite("p1", "Consider the ravens.")] }], [p1])).toBeNull();
  });

  it("remembers where the cited passage was", () => {
    const placed = { ...p1, near: 0.3 };
    expect(answerFrom([{ text: "x", cites: [cite("p1", "Worry adds nothing to your life.")] }], [placed])?.sources[0]).toEqual({
      videoId: "v1",
      quote: "Worry adds nothing to your life.",
      near: 0.3,
    });
  });

  it("falls back to a citation's position when it carries no source", () => {
    expect(answerFrom([{ text: "Pray.", cites: [cite(null, "When I was afraid I learned to pray.", 1)] }], [p1, p2])?.sources[0].videoId).toBe("v2");
  });

  it("cites no more than a handful of sources", () => {
    const many = Array.from({ length: 12 }, (_, index) => candidate(`p${index + 1}`, `v${index}`, `This is sentence number ${index} of many.`));
    const answer = answerFrom(many.map((c) => ({ text: "x", cites: [cite(c.ref, c.text)] })), many);
    expect(answer?.sources).toHaveLength(MAX_SOURCES);
  });
});

describe("showing a kept answer", () => {
  const view = (slug: string): MomentView => ({ slug, title: slug, series: null, speaker: null, quote: "q", startSeconds: 60, when: "about 1 min in" });
  const answer = {
    segments: [
      { text: "A", cites: [1] },
      { text: "B", cites: [2, 3] },
    ],
    sources: [
      { videoId: "v1", quote: "q1" },
      { videoId: "v2", quote: "q2" },
      { videoId: "v3", quote: "q3" },
    ],
  };

  it("renumbers when a sermon has gone", () => {
    const shown = withSources(answer, [view("a"), null, view("c")]);
    expect(shown?.sources.map((source) => [source.n, source.slug])).toEqual([
      [1, "a"],
      [2, "c"],
    ]);
    expect(shown?.segments.map((segment) => segment.cites)).toEqual([[1], [2]]);
  });

  it("has nothing to show when every sermon has gone", () => {
    expect(withSources(answer, [null, null, null])).toBeNull();
  });

  it("reads back only what this code writes", () => {
    expect(storedAnswer(answer.segments, answer.sources)).toEqual(answer);
    expect(storedAnswer([{ text: 1 }], [])).toBeNull();
    expect(storedAnswer([], [{ videoId: "v1", quote: "q", near: "x" }])).toBeNull();
    expect(storedAnswer("x", [])).toBeNull();
  });
});
