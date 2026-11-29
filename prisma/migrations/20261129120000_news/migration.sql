-- News: posts the church writes, kept at an address rather than sent once.
--
-- Not an Announcement (one line on a banner, gone when dismissed) and not a
-- Broadcast (delivered to inboxes, then nowhere). See NewsPost in the schema.

CREATE TABLE "NewsPost" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    -- The small formatting language lib/news-markup.ts reads. Never HTML.
    "body" TEXT NOT NULL DEFAULT '',
    "coverImageUrl" TEXT,
    "byline" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    -- The date on the post and the moment it goes up; a future value schedules.
    "publishedAt" TIMESTAMP(3),
    "memberOnly" BOOLEAN NOT NULL DEFAULT false,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    -- Set once, so taking a post down and putting it back never notifies twice.
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsPost_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NewsPost_slug_key" ON "NewsPost"("slug");
-- Every public read filters on both: published, and gone up by now.
CREATE INDEX "NewsPost_published_publishedAt_idx" ON "NewsPost"("published", "publishedAt");

-- A renamed post's old address keeps working, the same way a series' does.
ALTER TYPE "SlugAliasType" ADD VALUE 'NEWS_POST';

-- An admin-added homepage row of the latest posts. Not seeded.
ALTER TYPE "HomeRowType" ADD VALUE 'NEWS';

-- The plugin starts switched OFF, unlike most. A missing Plugin row reads as
-- enabled (getPluginStates fails open), so without this row every existing
-- site would grow a "News" link to an empty page the moment this deployed.
-- Off, posts can be written and scheduled at /admin/news first, and the
-- section switched on when there is something in it.
INSERT INTO "Plugin" ("id", "slug", "name", "description", "enabled", "createdAt")
VALUES (
    'plugin_news',
    'news',
    'News',
    'Posts at /news with a date, a byline and a picture — scheduled if you like, members-only if they need to be, with a feed for anyone who reads by RSS.',
    false,
    CURRENT_TIMESTAMP
)
ON CONFLICT ("slug") DO NOTHING;
