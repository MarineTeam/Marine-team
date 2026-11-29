import { describe, expect, it } from "vitest";
import {
  dateLine,
  newsFeedXml,
  excerptOf,
  isVisibleTo,
  notificationFor,
  pageFromParam,
  pictureOf,
  postState,
  resolvePublication,
  shouldNotify,
  visibleWhere,
} from "./news";

const NOW = new Date("2026-12-01T10:00:00Z");
const HOUR = 60 * 60 * 1000;
const earlier = new Date(NOW.getTime() - HOUR);
const later = new Date(NOW.getTime() + HOUR);

describe("postState", () => {
  it("is a draft until published", () => {
    expect(postState({ published: false, publishedAt: null }, NOW)).toBe("draft");
    expect(postState({ published: false, publishedAt: earlier }, NOW)).toBe("draft");
  });

  it("is scheduled while its date is still to come, and live once it has", () => {
    expect(postState({ published: true, publishedAt: later }, NOW)).toBe("scheduled");
    expect(postState({ published: true, publishedAt: earlier }, NOW)).toBe("live");
    expect(postState({ published: true, publishedAt: NOW }, NOW)).toBe("live");
  });

  it("calls published-with-no-date a draft, since the database can never show it", () => {
    expect(postState({ published: true, publishedAt: null }, NOW)).toBe("draft");
  });
});

/**
 * Applies a `visibleWhere` filter to a row the way Postgres would: equality,
 * and `lte` — where NULL compares as false, which is the case that matters.
 */
function matches(where: Record<string, unknown>, row: Record<string, unknown>): boolean {
  return Object.entries(where).every(([field, condition]) => {
    const value = row[field];
    if (condition && typeof condition === "object" && "lte" in condition) {
      return value instanceof Date && value.getTime() <= (condition.lte as Date).getTime();
    }
    return value === condition;
  });
}

describe("isVisibleTo and visibleWhere", () => {
  const rows = [false, true].flatMap((published) =>
    [null, earlier, NOW, later].flatMap((publishedAt) =>
      [false, true].map((memberOnly) => ({ published, publishedAt, memberOnly })),
    ),
  );

  it.each([false, true])("agree about every post (signed in: %s)", (signedIn) => {
    // The list is built from the filter and the post page from the predicate.
    // If they ever disagree, a post is listed and then 404s when opened, or
    // the other way round.
    const where = visibleWhere(signedIn, NOW) as Record<string, unknown>;
    for (const row of rows) {
      expect({ row, visible: matches(where, row) }).toEqual({ row, visible: isVisibleTo(row, signedIn, NOW) });
    }
  });

  it("shows a members-only post to members and to nobody else", () => {
    const post = { published: true, publishedAt: earlier, memberOnly: true };
    expect(isVisibleTo(post, true, NOW)).toBe(true);
    expect(isVisibleTo(post, false, NOW)).toBe(false);
  });

  it("shows a scheduled post to nobody, members included", () => {
    expect(isVisibleTo({ published: true, publishedAt: later, memberOnly: false }, true, NOW)).toBe(false);
  });
});

describe("resolvePublication", () => {
  const draft = { published: false, publishedAt: null };

  it("dates a post now when it is published with no date", () => {
    expect(resolvePublication(draft, { published: true }, NOW)).toEqual({ published: true, publishedAt: NOW });
  });

  it("keeps a chosen date, past or future", () => {
    expect(resolvePublication(draft, { published: true, publishedAt: later }, NOW).publishedAt).toBe(later);
    expect(resolvePublication(draft, { published: true, publishedAt: earlier }, NOW).publishedAt).toBe(earlier);
  });

  it("doesn't move the date of a live post when it is edited", () => {
    const live = { published: true, publishedAt: earlier };
    expect(resolvePublication(live, {}, NOW).publishedAt).toBe(earlier);
    expect(resolvePublication(live, { published: true }, NOW).publishedAt).toBe(earlier);
  });

  it("re-dates a live post now when its date is cleared on purpose", () => {
    const live = { published: true, publishedAt: earlier };
    expect(resolvePublication(live, { publishedAt: null }, NOW).publishedAt).toBe(NOW);
  });

  it("keeps the date when a post is taken down, so putting it back doesn't make it new", () => {
    const down = resolvePublication({ published: true, publishedAt: earlier }, { published: false }, NOW);
    expect(down).toEqual({ published: false, publishedAt: earlier });
    expect(resolvePublication(down, { published: true }, NOW).publishedAt).toBe(earlier);
  });

  it("leaves a draft undated", () => {
    expect(resolvePublication(draft, { published: false }, NOW)).toEqual(draft);
  });
});

describe("shouldNotify", () => {
  const draft = { published: false, publishedAt: null, notifiedAt: null };
  const goesUpNow = { published: true, publishedAt: NOW };

  it("tells members when Publish puts a post up and somebody asked", () => {
    expect(shouldNotify({ before: draft, after: goesUpNow, requested: true, now: NOW })).toBe(true);
  });

  it("doesn't when nobody asked", () => {
    expect(shouldNotify({ before: draft, after: goesUpNow, requested: false, now: NOW })).toBe(false);
  });

  it("doesn't when the save schedules the post for later", () => {
    const after = { published: true, publishedAt: later };
    expect(shouldNotify({ before: draft, after, requested: true, now: NOW })).toBe(false);
  });

  it("doesn't when a scheduled post's time has already come, since that went up quietly", () => {
    const before = { published: true, publishedAt: earlier, notifiedAt: null };
    expect(shouldNotify({ before, after: before, requested: true, now: NOW })).toBe(false);
  });

  it("doesn't when a live post is edited", () => {
    const before = { published: true, publishedAt: earlier, notifiedAt: earlier };
    expect(shouldNotify({ before, after: before, requested: true, now: NOW })).toBe(false);
  });

  it("never tells anybody twice, even after the post was taken down and put back", () => {
    const before = { published: false, publishedAt: earlier, notifiedAt: earlier };
    expect(shouldNotify({ before, after: { published: true, publishedAt: earlier }, requested: true, now: NOW })).toBe(
      false,
    );
  });

  it("does when a scheduled post is brought forward to now", () => {
    const before = { published: true, publishedAt: later, notifiedAt: null };
    expect(shouldNotify({ before, after: goesUpNow, requested: true, now: NOW })).toBe(true);
  });
});

describe("excerptOf", () => {
  it("uses the summary when there is one", () => {
    expect(excerptOf({ summary: "  Carols on the 21st.  ", body: "Long body" })).toBe("Carols on the 21st.");
  });

  it("falls back to the opening of the body, formatting gone", () => {
    expect(excerptOf({ summary: null, body: "## Heading\n\nJoin us for **carols**." })).toBe("Join us for carols.");
  });

  it("cuts a long body at a word, not mid-word", () => {
    const excerpt = excerptOf({ summary: "", body: "word ".repeat(100) }, 22);
    expect(excerpt).toBe("word word word word…");
  });
});

describe("pictureOf", () => {
  it("prefers the cover, then the first picture in the body", () => {
    expect(pictureOf({ coverImageUrl: "/cover.jpg", body: "![a](/a.jpg)" })).toBe("/cover.jpg");
    expect(pictureOf({ coverImageUrl: null, body: "text\n\n![a](/a.jpg)" })).toBe("/a.jpg");
    expect(pictureOf({ coverImageUrl: null, body: "no pictures" })).toBeNull();
  });
});

describe("notificationFor", () => {
  it("sends the title, the summary and where to find it", () => {
    expect(notificationFor({ slug: "carols", title: "Carols", summary: "On the 21st.", body: "" })).toEqual({
      title: "Carols",
      body: "On the 21st.",
      url: "/news/carols",
    });
  });

  it("says something rather than nothing when the post has no words yet", () => {
    expect(notificationFor({ slug: "x", title: "Photos", summary: null, body: "![a](/a.jpg)" }).body).toBe(
      "New on the news page.",
    );
  });
});

describe("pageFromParam", () => {
  it.each([
    [undefined, 1],
    ["", 1],
    ["1", 1],
    ["3", 3],
    [["4", "9"], 4],
    ["0", 1],
    ["-2", 1],
    ["2.5", 1],
    ["abc", 1],
    ["99999999999", 1],
  ])("reads %j as page %i", (input, expected) => {
    expect(pageFromParam(input as string | string[] | undefined)).toBe(expected);
  });
});

describe("dateLine", () => {
  it("is a date with the day of the week, and no time", () => {
    // Whether a comma follows the weekday depends on the ICU build Node ships
    // with, so the parts are checked rather than one build's punctuation.
    const line = dateLine(new Date(2026, 11, 1, 15, 30), "en-GB");
    expect(line).toMatch(/^Tuesday,? 1 December 2026$/);
    expect(line).not.toMatch(/15|30|:/);
  });
});

describe("newsFeedXml", () => {
  const post = {
    slug: "carols",
    title: "Carols & mince pies <on the 21st>",
    summary: null,
    body: "Join us for **carols**.",
    byline: "Revd O'Brien",
    publishedAt: new Date("2026-12-01T10:00:00Z"),
  };

  it("lists each post with its link, date, author and excerpt", () => {
    const xml = newsFeedXml({ siteName: "St Mary's", baseUrl: "https://example.org", posts: [post] });
    expect(xml).toContain("<link>https://example.org/news/carols</link>");
    expect(xml).toContain('<guid isPermaLink="true">https://example.org/news/carols</guid>');
    expect(xml).toContain("<pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>");
    expect(xml).toContain("<dc:creator>Revd O&apos;Brien</dc:creator>");
    // The excerpt, formatting gone — not the post as written, and not HTML.
    expect(xml).toContain("<description>Join us for carols.</description>");
    expect(xml).toContain("<lastBuildDate>Tue, 01 Dec 2026 10:00:00 GMT</lastBuildDate>");
  });

  it("escapes what people typed, so a title can't break the document", () => {
    const xml = newsFeedXml({ siteName: "St Mary's", baseUrl: "https://example.org", posts: [post] });
    expect(xml).toContain("<title>Carols &amp; mince pies &lt;on the 21st&gt;</title>");
    expect(xml).toContain("<title>St Mary&apos;s — News</title>");
    expect(xml).not.toContain("<on the 21st>");
  });

  it("is still a feed with nothing in it", () => {
    const xml = newsFeedXml({ siteName: "St Mary's", baseUrl: "https://example.org", posts: [] });
    expect(xml).toContain("<channel>");
    expect(xml).not.toContain("<item>");
    expect(xml).not.toContain("lastBuildDate");
  });
});
