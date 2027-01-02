import { describe, expect, it } from "vitest";
import {
  checkBallot,
  draftMinutes,
  representedByProxy,
  voteVerdict,
  checkRoomCounts,
  electionResult,
  noticeGiven,
  papersText,
  parseCandidates,
  parsePapers,
  proxyVerdict,
  quorumNeeded,
  quorumState,
  resolutionResult,
  resultLine,
  tallyAnswers,
} from "./meetings";

describe("quorum", () => {
  it("takes the larger of the share and the minimum", () => {
    expect(quorumNeeded(90, 33, 0)).toBe(30); // 29.7 rounds up: a third means a third
    expect(quorumNeeded(90, 33, 40)).toBe(40);
    expect(quorumNeeded(10, 0, 0)).toBe(0);
    expect(quorumNeeded(10, 250, 0)).toBe(10);
  });

  it("counts proxies only where the constitution allows", () => {
    const base = { rollSize: 30, present: 8, representedByProxy: 3, percent: 33, minimum: 0 };
    expect(quorumState({ ...base, proxiesCount: true })).toEqual({ needed: 10, counted: 11, met: true });
    expect(quorumState({ ...base, proxiesCount: false })).toEqual({ needed: 10, counted: 8, met: false });
  });
});

describe("noticeGiven", () => {
  const meeting = new Date("2027-03-14T19:00:00Z");
  it("counts whole days between the notice and the meeting", () => {
    expect(noticeGiven(new Date("2027-02-28T19:00:00Z"), meeting, 14)).toEqual({ sent: true, days: 14, enough: true });
    expect(noticeGiven(new Date("2027-03-01T09:00:00Z"), meeting, 14)).toEqual({ sent: true, days: 13, enough: false });
  });

  it("never counts below nought, for a meeting moved before its own notice", () => {
    expect(noticeGiven(new Date("2027-03-15T09:00:00Z"), meeting, 14)).toEqual({ sent: true, days: 0, enough: false });
  });

  it("knows when no notice went", () => {
    expect(noticeGiven(null, meeting, 14)).toEqual({ sent: false, days: 0, enough: false });
  });
});

describe("proxyVerdict", () => {
  const base = {
    maxProxies: 2,
    grantorId: "a",
    holderId: "b",
    grantorEligible: true,
    holderEligible: true,
    holderHasGiven: false,
    holderHolds: 0,
    started: false,
  };

  it("lets one member ask another", () => {
    expect(proxyVerdict(base)).toEqual({ ok: true });
  });

  it("refuses each thing a constitution forbids", () => {
    expect(proxyVerdict({ ...base, maxProxies: 0 }).ok).toBe(false);
    expect(proxyVerdict({ ...base, started: true }).ok).toBe(false);
    expect(proxyVerdict({ ...base, grantorEligible: false }).ok).toBe(false);
    expect(proxyVerdict({ ...base, holderId: "a" }).ok).toBe(false);
    expect(proxyVerdict({ ...base, holderEligible: false }).ok).toBe(false);
    expect(proxyVerdict({ ...base, holderHasGiven: true }).ok).toBe(false);
    expect(proxyVerdict({ ...base, holderHolds: 2 }).ok).toBe(false);
  });
});

describe("checkBallot", () => {
  const resolution = { kind: "RESOLUTION" as const, candidates: [], seats: 1 };
  const election = { kind: "ELECTION" as const, candidates: ["Ada", "Ben", "Cy"], seats: 2 };

  it("takes exactly one answer to a resolution", () => {
    expect(checkBallot(resolution, ["FOR"])).toEqual({ ok: true, answers: ["FOR"] });
    expect(checkBallot(resolution, ["FOR", "AGAINST"]).ok).toBe(false);
    expect(checkBallot(resolution, ["MAYBE"]).ok).toBe(false);
    expect(checkBallot(resolution, []).ok).toBe(false);
  });

  it("takes up to the number of seats, from the candidates, each once", () => {
    expect(checkBallot(election, ["Ada", "Cy"])).toEqual({ ok: true, answers: ["Ada", "Cy"] });
    expect(checkBallot(election, ["Ada", "Ben", "Cy"]).ok).toBe(false);
    expect(checkBallot(election, ["Ada", "Ada"]).ok).toBe(false);
    expect(checkBallot(election, ["Zed"]).ok).toBe(false);
    expect(checkBallot(election, []).ok).toBe(false);
  });

  it("takes an abstention in an election only on its own", () => {
    expect(checkBallot(election, ["ABSTAIN"]).ok).toBe(true);
    expect(checkBallot(election, ["ABSTAIN", "Ada"]).ok).toBe(false);
  });

  it("knows which answers need a running count", () => {
    expect(tallyAnswers(resolution)).toEqual(["FOR", "AGAINST", "ABSTAIN"]);
    expect(tallyAnswers(election)).toEqual(["Ada", "Ben", "Cy", "ABSTAIN"]);
  });
});

describe("checkRoomCounts", () => {
  it("keeps whole numbers for real answers, dropping noughts", () => {
    expect(checkRoomCounts({ kind: "RESOLUTION", candidates: [] }, { FOR: 12, AGAINST: 0, ABSTAIN: 2 })).toEqual({
      ok: true,
      counts: { FOR: 12, ABSTAIN: 2 },
    });
  });

  it("refuses an answer the motion doesn't have, and a count that isn't a count", () => {
    expect(checkRoomCounts({ kind: "RESOLUTION", candidates: [] }, { MAYBE: 1 }).ok).toBe(false);
    expect(checkRoomCounts({ kind: "RESOLUTION", candidates: [] }, { FOR: -1 }).ok).toBe(false);
    expect(checkRoomCounts({ kind: "RESOLUTION", candidates: [] }, { FOR: 1.5 }).ok).toBe(false);
  });
});

describe("resolutionResult", () => {
  it("adds the room to the online votes", () => {
    const result = resolutionResult({ FOR: 10, AGAINST: 4, ABSTAIN: 1 }, { FOR: 20, AGAINST: 5 }, "SIMPLE");
    expect(result).toMatchObject({ for: 30, against: 9, abstain: 1, passed: true });
  });

  it("fails on a tie", () => {
    expect(resolutionResult({ FOR: 5, AGAINST: 5 }, {}, "SIMPLE").passed).toBe(false);
  });

  it("needs two thirds of those voting for or against, when asked — abstentions decide nothing", () => {
    expect(resolutionResult({ FOR: 20, AGAINST: 10, ABSTAIN: 30 }, {}, "TWO_THIRDS").passed).toBe(true);
    expect(resolutionResult({ FOR: 19, AGAINST: 10 }, {}, "TWO_THIRDS").passed).toBe(false);
    expect(resolutionResult({}, {}, "TWO_THIRDS").passed).toBe(false);
  });

  it("reads as the minutes would put it", () => {
    expect(resultLine(resolutionResult({ FOR: 30, AGAINST: 9, ABSTAIN: 1 }, {}, "TWO_THIRDS"))).toBe(
      "Carried — 30 for, 9 against, 1 abstaining (two thirds needed).",
    );
  });
});

describe("electionResult", () => {
  const names = ["Ada", "Ben", "Cy", "Dee"];

  it("elects the most votes, room and online together", () => {
    const result = electionResult(names, 2, { Ada: 10, Ben: 4, Cy: 6 }, { Ben: 5, Dee: 1 });
    expect(result.ranked.filter((row) => row.elected).map((row) => row.candidate)).toEqual(["Ada", "Ben"]);
    expect(result.tieForLastSeat).toBeNull();
  });

  it("elects nobody tied for the last seat, and names them", () => {
    const result = electionResult(names, 2, { Ada: 10, Ben: 6, Cy: 6, Dee: 1 }, {});
    expect(result.ranked.filter((row) => row.elected).map((row) => row.candidate)).toEqual(["Ada"]);
    expect(result.tieForLastSeat).toEqual(["Ben", "Cy"]);
    expect(resultLine(result)).toBe("Elected: Ada. A tie for the last place between Ben and Cy.");
  });

  it("elects a tie when there are seats enough for everybody in it", () => {
    const result = electionResult(names, 3, { Ada: 10, Ben: 6, Cy: 6, Dee: 1 }, {});
    expect(result.ranked.filter((row) => row.elected).map((row) => row.candidate)).toEqual(["Ada", "Ben", "Cy"]);
  });

  it("never elects somebody with no votes", () => {
    const result = electionResult(names, 2, { Ada: 3 }, {});
    expect(result.ranked.filter((row) => row.elected).map((row) => row.candidate)).toEqual(["Ada"]);
    expect(electionResult(names, 1, {}, {}).ranked.some((row) => row.elected)).toBe(false);
  });
});

describe("parseCandidates and parsePapers", () => {
  it("reads one candidate a line", () => {
    expect(parseCandidates(" Ada Lovelace \n\nBen  Okri\nAda Lovelace")).toEqual({
      ok: true,
      candidates: ["Ada Lovelace", "Ben Okri"],
    });
    expect(parseCandidates("").ok).toBe(false);
    expect(parseCandidates("abstain").ok).toBe(false);
  });

  it("reads papers as title and link, and refuses a link that isn't one", () => {
    const parsed = parsePapers("Accounts 2026 | /files/accounts-2026\nReport | https://example.org/report.pdf");
    expect(parsed).toEqual({
      ok: true,
      papers: [
        { title: "Accounts 2026", url: "/files/accounts-2026" },
        { title: "Report", url: "https://example.org/report.pdf" },
      ],
    });
    if (parsed.ok) expect(papersText(parsed.papers)).toContain("Accounts 2026 | /files/accounts-2026");
    expect(parsePapers("Bad | javascript:alert(1)").ok).toBe(false);
    expect(parsePapers("Bad | //evil.example").ok).toBe(false);
    expect(parsePapers("No link here").ok).toBe(false);
  });
});

describe("representedByProxy", () => {
  it("counts a proxy only when the holder came and the member didn't", () => {
    const proxies = [
      { grantorId: "ruth", holderId: "sam" },
      { grantorId: "ann", holderId: "sam" },
      { grantorId: "bob", holderId: "absent" },
    ];
    expect(representedByProxy(proxies, new Set(["sam"]))).toBe(2);
    expect(representedByProxy(proxies, new Set(["sam", "ruth"]))).toBe(1);
    expect(representedByProxy(proxies, new Set())).toBe(0);
  });
});

describe("voteVerdict", () => {
  const base = { noticeSent: true, motionOpen: true, voterEligible: true, forGrantor: null };
  it("lets a member on the roll vote on an open motion", () => {
    expect(voteVerdict(base)).toEqual({ ok: true });
    expect(voteVerdict({ ...base, motionOpen: false }).ok).toBe(false);
    expect(voteVerdict({ ...base, voterEligible: false }).ok).toBe(false);
  });

  it("lets a proxy be used only by its holder, and only while the member is away", () => {
    expect(voteVerdict({ ...base, forGrantor: { holdsProxy: true, grantorPresent: false } }).ok).toBe(true);
    expect(voteVerdict({ ...base, forGrantor: { holdsProxy: false, grantorPresent: false } }).ok).toBe(false);
    expect(voteVerdict({ ...base, forGrantor: { holdsProxy: true, grantorPresent: true } }).ok).toBe(false);
  });
});

describe("draftMinutes", () => {
  it("writes who was there, the quorum and each result", () => {
    const text = draftMinutes({
      title: "Annual members' meeting",
      when: "Sunday 14 March 2027, 19:00",
      place: "The hall",
      present: 31,
      byProxy: 4,
      apologies: ["Ann Lee", "Bob Day"],
      quorum: { needed: 30, counted: 35, met: true },
      motions: [
        { title: "Adopt the accounts", line: "Carried — 30 for, 1 against, 0 abstaining." },
        { title: "Any other business", line: null },
      ],
    });
    expect(text).toContain("Present: 31 members, and 4 represented by proxy.");
    expect(text).toContain("Apologies: Ann Lee, Bob Day.");
    expect(text).toContain("The meeting was quorate (35 counted, 30 needed).");
    expect(text).toContain("1. Adopt the accounts\nCarried");
    expect(text).toContain("2. Any other business\nNot put to a vote.");
  });
});
