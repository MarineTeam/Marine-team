import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  askerCount,
  asSeenByReporter,
  clipUserAgent,
  describeDevice,
  duplicateTarget,
  fromOlderBuild,
  isOpen,
  recipientsOf,
  redactPath,
  redactText,
  replyNotification,
  shouldTellReporters,
  shouldTellTriagers,
  statusLabel,
} from "./feedback";

const SECRET = "Zx9_secret-Token1";

describe("redactPath", () => {
  it.each([
    [`/s/${SECRET}`, "/s/[token]"],
    [`/share/unlock/${SECRET}`, "/share/unlock/[token]"],
    [`/api/calendar/${SECRET}/marine-team.ics`, "/api/calendar/[token]/marine-team.ics"],
    [`https://church.example/s/${SECRET}?ref=x#y`, "/s/[token]"],
  ])("replaces the secret in %s", (input, expected) => {
    expect(redactPath(input)).toBe(expected);
  });

  it("drops the query string and fragment, which may carry a token or a search", () => {
    expect(redactPath("/search?q=marriage+counselling#top")).toBe("/search");
    expect(redactPath(`/link?code=${SECRET}`)).toBe("/link");
  });

  it("leaves an ordinary page alone", () => {
    expect(redactPath("/videos/advent-2026")).toBe("/videos/advent-2026");
    expect(redactPath("/admin/events/clx123")).toBe("/admin/events/clx123");
  });

  it("doesn't mistake a page that merely starts the same way", () => {
    expect(redactPath("/series/s")).toBe("/series/s");
    expect(redactPath("/share")).toBe("/share");
  });

  it("gives nothing for nothing", () => {
    expect(redactPath(null)).toBeNull();
    expect(redactPath("")).toBeNull();
  });

  it("is short however long the address", () => {
    expect(redactPath("/" + "a".repeat(5000))!.length).toBeLessThanOrEqual(300);
  });
});

/**
 * Every route with a token in its address, found on disk, must be redacted.
 * Adding a `[token]` route without adding it to SECRET_ROUTES fails here
 * rather than leaking that route's tokens into the feedback queue.
 */
describe("every [token] route in the app", () => {
  const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../app");

  function tokenRoutes(dir: string, segments: string[] = []): string[][] {
    const found: string[][] = [];
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (!statSync(full).isDirectory()) continue;
      // Route groups — "(marketing)" — don't appear in the address.
      const next = entry.startsWith("(") && entry.endsWith(")") ? segments : [...segments, entry];
      if (entry === "[token]") found.push(next);
      found.push(...tokenRoutes(full, next));
    }
    return found;
  }

  const routes = tokenRoutes(appDir);

  it("has some to check", () => {
    expect(routes.length).toBeGreaterThan(0);
  });

  it.each(routes.map((segments) => [`/${segments.join("/")}`, segments]))("redacts %s", (_label, segments) => {
    const real = `/${(segments as string[]).map((part) => (part === "[token]" ? SECRET : part)).join("/")}`;
    expect(redactPath(real)).not.toContain(SECRET);
    expect(redactPath(`${real}/more`)).not.toContain(SECRET);
    expect(redactText(`Failed to fetch ${real}: 500`)).not.toContain(SECRET);
  });
});

describe("redactText", () => {
  it("redacts a secret address wherever it appears in a message", () => {
    expect(redactText(`GET https://x.example/api/calendar/${SECRET}/marine-team.ics failed`)).toBe(
      "GET https://x.example/api/calendar/[token]/marine-team.ics failed",
    );
    expect(redactText(`/s/${SECRET} then /s/${SECRET}`)).toBe("/s/[token] then /s/[token]");
  });

  it("leaves a message with no address in it alone", () => {
    expect(redactText("Cannot read properties of undefined (reading 'title')")).toBe(
      "Cannot read properties of undefined (reading 'title')",
    );
  });

  it("is cut short, and empty is nothing", () => {
    expect(redactText("x".repeat(10_000))!.length).toBe(500);
    expect(redactText("   ")).toBeNull();
    expect(redactText(undefined)).toBeNull();
  });

  it("stays fast on text built to make a matcher re-scan", () => {
    const hostile = "/s/".repeat(50_000) + "/api/calendar/".repeat(10_000);
    const started = performance.now();
    redactText(hostile, 500);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe("clipUserAgent", () => {
  it("keeps it short, and empty is nothing", () => {
    expect(clipUserAgent("x".repeat(1000))!.length).toBe(300);
    expect(clipUserAgent("  ")).toBeNull();
  });
});

describe("describeDevice", () => {
  it.each([
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
      "Safari on iPhone",
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
      "Chrome on Android",
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36",
      "Samsung Internet on Android",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0",
      "Edge on Windows",
    ],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:127.0) Gecko/20100101 Firefox/127.0", "Firefox on Mac"],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1",
      "Chrome on iPhone",
    ],
    [
      "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Chrome on ChromeOS",
    ],
  ])("reads %s", (ua, expected) => {
    expect(describeDevice(ua)).toBe(expected);
  });

  it("admits not knowing", () => {
    expect(describeDevice(null)).toBe("Unknown device");
    expect(describeDevice("curl/8.0")).toBe("Unknown device");
  });
});

describe("fromOlderBuild", () => {
  it("says so when the page and the server are different builds", () => {
    expect(fromOlderBuild({ pageVersion: "abc", serverVersion: "def" })).toBe(true);
    expect(fromOlderBuild({ pageVersion: "abc", serverVersion: "abc" })).toBe(false);
  });

  it("can't say without both", () => {
    expect(fromOlderBuild({ pageVersion: null, serverVersion: "def" })).toBeNull();
    expect(fromOlderBuild({ pageVersion: "", serverVersion: "" })).toBeNull();
  });
});

describe("statuses", () => {
  it("is open until it is done, declined or merged", () => {
    expect(isOpen("NEW")).toBe(true);
    expect(isOpen("ACCEPTED")).toBe(true);
    expect(isOpen("DONE")).toBe(false);
    expect(isOpen("DECLINED")).toBe(false);
    expect(isOpen("DUPLICATE")).toBe(false);
  });

  it("words each step for the kind of report it is", () => {
    expect(statusLabel("PROBLEM", "ACCEPTED")).toBe("Confirmed");
    expect(statusLabel("IDEA", "ACCEPTED")).toBe("Planned");
    expect(statusLabel("PROBLEM", "DONE")).toBe("Fixed");
    expect(statusLabel("IDEA", "DECLINED")).toBe("Not planned");
  });
});

describe("askerCount", () => {
  it("counts a member once however many times they said it, and each visitor", () => {
    expect(askerCount([{ userId: "a" }, { userId: "a" }, { userId: "b" }, { userId: null }, { userId: null }])).toBe(4);
  });
});

describe("duplicateTarget", () => {
  it("points at the original, never at a duplicate", () => {
    expect(duplicateTarget({ id: "c" }, { id: "b", duplicateOfId: "a" })).toEqual({ ok: true, rootId: "a" });
    expect(duplicateTarget({ id: "b" }, { id: "a", duplicateOfId: null })).toEqual({ ok: true, rootId: "a" });
  });

  it("refuses itself, directly or round a loop", () => {
    expect(duplicateTarget({ id: "a" }, { id: "a", duplicateOfId: null }).ok).toBe(false);
    expect(duplicateTarget({ id: "a" }, { id: "b", duplicateOfId: "a" }).ok).toBe(false);
  });
});

describe("recipientsOf", () => {
  it("is everybody who said it, once each, and no visitors", () => {
    expect(recipientsOf([{ userId: "a" }, { userId: null }, { userId: "b" }, { userId: "a" }])).toEqual(["a", "b"]);
  });
});

describe("shouldTellReporters", () => {
  const open = { status: "NEW" as const, reply: null };

  it("tells them about a new reply", () => {
    expect(shouldTellReporters(open, { status: "NEW", reply: "Which phone was it on?" })).toBe(true);
  });

  it("tells them when it is fixed or turned down", () => {
    expect(shouldTellReporters(open, { status: "DONE", reply: null })).toBe(true);
    expect(shouldTellReporters(open, { status: "DECLINED", reply: null })).toBe(true);
  });

  it("tells them once about both at once", () => {
    // One save, one notification — the caller sends once on true.
    expect(shouldTellReporters(open, { status: "DONE", reply: "Fixed in the update." })).toBe(true);
  });

  it("doesn't tell them it was merely acknowledged or merged", () => {
    expect(shouldTellReporters(open, { status: "ACCEPTED", reply: null })).toBe(false);
    expect(shouldTellReporters(open, { status: "DUPLICATE", reply: null })).toBe(false);
  });

  it("doesn't tell them again when nothing they'd see changed", () => {
    const done = { status: "DONE" as const, reply: "Fixed." };
    expect(shouldTellReporters(done, done)).toBe(false);
    expect(shouldTellReporters(done, { status: "DONE", reply: "  Fixed.  " })).toBe(false);
    expect(shouldTellReporters({ status: "NEW", reply: "hi" }, { status: "NEW", reply: "" })).toBe(false);
  });
});

describe("replyNotification", () => {
  it("sends the reply when there is one", () => {
    expect(replyNotification({ kind: "PROBLEM", status: "DONE", reply: "Fixed on Tuesday." })).toEqual({
      title: "About the problem you reported",
      body: "Fixed on Tuesday.",
      url: "/feedback",
    });
  });

  it("says what happened when there isn't", () => {
    expect(replyNotification({ kind: "PROBLEM", status: "DONE", reply: null }).body).toBe(
      "It's fixed. Thank you for telling us.",
    );
    expect(replyNotification({ kind: "IDEA", status: "DONE", reply: null }).body).toBe(
      "It's done. Thank you for suggesting it.",
    );
    expect(replyNotification({ kind: "IDEA", status: "DECLINED", reply: "" }).title).toBe("About your suggestion");
  });
});

describe("shouldTellTriagers", () => {
  it("tells them when the first report lands in an empty queue, and not for each after", () => {
    expect(shouldTellTriagers(0)).toBe(true);
    expect(shouldTellTriagers(1)).toBe(false);
    expect(shouldTellTriagers(20)).toBe(false);
  });
});

describe("asSeenByReporter", () => {
  it("gives a duplicate its original's answer", () => {
    const mine = { kind: "PROBLEM" as const, status: "DUPLICATE" as const, reply: null };
    expect(asSeenByReporter(mine, { status: "DONE", reply: "Fixed." })).toEqual({ status: "DONE", reply: "Fixed." });
  });

  it("shows anything else as it is", () => {
    const mine = { kind: "IDEA" as const, status: "ACCEPTED" as const, reply: "Good idea." };
    expect(asSeenByReporter(mine, null)).toEqual({ status: "ACCEPTED", reply: "Good idea." });
  });
});
