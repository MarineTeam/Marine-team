import { describe, expect, it } from "vitest";
import { escapeHtml, paragraphsHtml } from "./email-html";
import {
  emailDay,
  hasChurchNews,
  isSendDay,
  nextSendAt,
  parseDigest,
  renderWeeklyEmail,
  unsubscribeHeaders,
  weekOf,
  windowAround,
  worthSending,
  type Digest,
} from "./weekly-email";

const empty: Digest = { intro: null, news: [], events: [], sermons: [] };
const full: Digest = {
  intro: "A busy week.\n\nSee you Sunday.",
  news: [{ title: "Harvest raised £1,240", detail: "Thank you to everyone.", url: "/news/harvest" }],
  events: [{ title: "Carols by candlelight", detail: "Sunday 21 December, 18:00 · St Mary's", url: "/events/carols" }],
  sermons: [{ title: "Advent 2: Hope", detail: "Advent", url: "/videos/advent-2" }],
};

const render = (digest: Digest, rota: Parameters<typeof renderWeeklyEmail>[0]["rota"] = []) =>
  renderWeeklyEmail({
    churchName: "St Mary's",
    baseUrl: "https://stmarys.example",
    digest,
    rota,
    unsubscribeUrl: "https://stmarys.example/email/unsubscribe/tok",
  });

describe("escapeHtml and paragraphsHtml", () => {
  it("escapes everything that could open markup or an attribute", () => {
    expect(escapeHtml(`<a href="x" onclick='y'>&`)).toBe("&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;");
  });

  it("keeps paragraphs and line breaks, rather than one run-on line", () => {
    expect(paragraphsHtml("Service moved.\n\nMeet in the hall\nat 10.")).toBe(
      "<p>Service moved.</p>\n<p>Meet in the hall<br>at 10.</p>",
    );
  });

  it("escapes inside paragraphs too", () => {
    expect(paragraphsHtml("<script>x</script>")).toBe("<p>&lt;script&gt;x&lt;/script&gt;</p>");
  });
});

describe("when", () => {
  it("is the chosen weekday, in UTC", () => {
    const friday = new Date("2026-12-11T06:30:00Z");
    expect(isSendDay(friday, 5)).toBe(true);
    expect(isSendDay(friday, 4)).toBe(false);
  });

  it("names the week by the day it went out, at midnight UTC", () => {
    expect(weekOf(new Date("2026-12-11T06:30:00Z")).toISOString()).toBe("2026-12-11T00:00:00.000Z");
  });

  it("looks a week back for what was published and a week ahead for what's on", () => {
    const now = new Date("2026-12-11T06:30:00Z");
    const { since, until } = windowAround(now);
    expect(since.toISOString()).toBe("2026-12-04T06:30:00.000Z");
    expect(until.toISOString()).toBe("2026-12-18T06:30:00.000Z");
  });
});

describe("whether", () => {
  it("has nothing to say with nothing in it, even with an intro", () => {
    expect(hasChurchNews({ ...empty, intro: "Hello" })).toBe(false);
    expect(hasChurchNews(full)).toBe(true);
  });

  it("is worth sending to somebody on the rota even in a quiet week", () => {
    expect(worthSending(empty, [])).toBe(false);
    expect(worthSending(empty, [{ when: "Sunday", what: "Welcome team", url: null }])).toBe(true);
  });
});

describe("parseDigest", () => {
  it("reads back what was frozen, and refuses anything else", () => {
    expect(parseDigest(JSON.parse(JSON.stringify(full)))).toEqual(full);
    expect(parseDigest({ news: "nope" })).toBeNull();
    expect(parseDigest(null)).toBeNull();
  });
});

describe("renderWeeklyEmail", () => {
  it("names the church in the subject", () => {
    expect(render(full).subject).toBe("This week at St Mary's");
  });

  it("puts the person's rota first, then news, what's on and what's new", () => {
    const { html, text } = render(full, [{ when: "Sunday 14 December", what: "Welcome team · 10:00 Morning Worship", url: "/services/abc" }]);
    const order = ["You&#39;re on", "News", "Coming up", "New to watch"].map((heading) => html.indexOf(`>${heading}</h2>`));
    expect(order.every((at, index) => at > 0 && (index === 0 || at > order[index - 1]))).toBe(true);
    expect(text.indexOf("YOU'RE ON")).toBeLessThan(text.indexOf("NEWS"));
  });

  it("leaves out a section with nothing in it", () => {
    const { html } = render({ ...full, sermons: [] });
    expect(html).not.toContain("New to watch");
  });

  it("makes every link absolute, since an email has no site to be relative to", () => {
    const { html, text } = render(full);
    expect(html).toContain('href="https://stmarys.example/news/harvest"');
    expect(text).toContain("https://stmarys.example/events/carols");
    expect(html).not.toMatch(/href="\//);
  });

  it("escapes everything anybody typed", () => {
    const hostile: Digest = {
      intro: "<img src=x onerror=alert(1)>",
      news: [{ title: '<script>alert("t")</script>', detail: "a & b", url: '/news/x"onmouseover="alert(1)' }],
      events: [],
      sermons: [],
    };
    const { html } = render(hostile, [{ when: "<b>", what: "</h2><script>", url: null }]);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;script&gt;alert(&quot;t&quot;)&lt;/script&gt;");
    expect(html).toContain("a &amp; b");
    // A quote in a URL can't close the attribute and start another.
    expect(html).not.toContain('"onmouseover="');
  });

  it("keeps the intro's paragraphs", () => {
    expect(render(full).html).toContain("A busy week.</p>");
    expect(render(full).html).toContain("See you Sunday.</p>");
  });

  it("always carries a way out", () => {
    const { html, text } = render(full);
    expect(html).toContain('href="https://stmarys.example/email/unsubscribe/tok"');
    expect(text).toContain("Stop the weekly email: https://stmarys.example/email/unsubscribe/tok");
  });
});

describe("unsubscribeHeaders", () => {
  it("lets a mail app unsubscribe in one click", () => {
    expect(unsubscribeHeaders("https://x.example/api/email/unsubscribe/t")).toEqual({
      "List-Unsubscribe": "<https://x.example/api/email/unsubscribe/t>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });
});

describe("emailDay", () => {
  it("is a weekday and a date", () => {
    expect(emailDay(new Date("2026-12-13T00:00:00Z"))).toMatch(/^Sunday,? 13 December$/);
  });
});

describe("nextSendAt", () => {
  // Thursday 10 December 2026, 12:00 UTC.
  const thursdayNoon = new Date("2026-12-10T12:00:00Z");

  it("is the next chosen weekday at the job's time", () => {
    expect(nextSendAt(thursdayNoon, 5).toISOString()).toBe("2026-12-11T06:30:00.000Z");
    expect(nextSendAt(thursdayNoon, 1).toISOString()).toBe("2026-12-14T06:30:00.000Z");
  });

  it("is today if today is the day and the job hasn't run yet", () => {
    expect(nextSendAt(new Date("2026-12-10T05:00:00Z"), 4).toISOString()).toBe("2026-12-10T06:30:00.000Z");
  });

  it("is a week on once today's has gone, or has been sent", () => {
    expect(nextSendAt(thursdayNoon, 4).toISOString()).toBe("2026-12-17T06:30:00.000Z");
    expect(nextSendAt(new Date("2026-12-10T05:00:00Z"), 4, true).toISOString()).toBe("2026-12-17T06:30:00.000Z");
  });
});
