# Features

A complete list of what's built. See [README.md](./README.md) for setup and
[CHANGELOG.md](./CHANGELOG.md) for release history.

Everything past the media library is a plugin, off until an admin turns it on
at `/admin/plugins` — a church that wants a video site is not given a prayer
wall it never asked for.

## Where things are

| For the congregation | |
| --- | --- |
| `/` `/categories` `/series` `/videos` | the library |
| `/search` | one search across titles, descriptions, transcripts and hymn text — and, with Search by meaning, the moments in sermons that speak to a question |
| `/ask` | Ask the sermons: a question answered from the church's own sermons, each point linked to where it was said |
| `/services` | the running order for a service, and the hymns in it |
| `/calendar` | the rota, for people with no account |
| `/news` | what's happening — dated posts, with a feed at `/news/feed.xml` |
| `/events` | what's on, and signing up (including things that repeat) |
| `/forms` | connect cards and sign-up forms |
| `/prayer` | the prayer wall |
| `/groups` | small groups |
| `/plans` | Bible reading plans: a passage a day, ticked off as you go |
| `/signups` | sign-up sheets and meal trains: who is doing what |
| `/next-steps` | a newcomer's own path into church life, and where they are on it |
| `/meetings` | members' meetings: the notice and papers, apologies and proxies, voting, and the minutes |
| `/lifts` | lifts to church: offering a seat, asking for one, and the lifts you've agreed |
| `/courses` | courses: what's running, signing up, and the sessions |
| `/concern` | telling the safeguarding leads about a worry |
| `/safeguarding` | the concerns raised, for the safeguarding leads only |
| `/care` | the pastoral care list, for the care team only |
| `/occasions` | asking for a baptism, a wedding or a funeral, and following the request |
| `/hire` | hiring a room: prices, when it's free (without whose bookings), and asking |
| `/kiosk` | the check-in tablet by the door: families find themselves by a QR code or phone number, and labels print |
| `/checkin/family` | a parent's family QR code for the tablet, with a card to print |
| `/trips` | youth trips and weekends away: signing a child up with consent and medical details, and paying in instalments |
| `/trips/lead/[id]` | a trip's register for its leaders: headcounts that work with no signal, each child's details, and the emergency sheet |
| `/feedback` | telling us something's broken, or that you wish it did something — and hearing back |
| `/live` | a live stream, with chat |
| `/tv` | the same library, for a remote control |
| `/link` | signing a television in |
| `/profile` | your own rota, events, groups, downloads and televisions |
| `/profile/settings` | how the site behaves for you — and a copy of your data |

| For whoever runs it | |
| --- | --- |
| `/admin/series` `/admin/videos` `/admin/files` | the library |
| `/admin/services` `/admin/teams` | a service and who is serving at it |
| `/admin/schedules` `/admin/people` | rotas from a spreadsheet |
| `/admin/news` | writing, scheduling and publishing news |
| `/admin/events` `/admin/forms` `/admin/groups` `/admin/prayer` | church life |
| `/admin/broadcasts` | one message to everybody |
| `/admin/reading-plans` | writing reading plans, one line a day |
| `/admin/signups` | sign-up sheets and meal trains, and who has put their name down |
| `/admin/next-steps` | the newcomers' path, who is on it, and how far people get |
| `/admin/sermon-drafts` | a summary, chapters and discussion questions drafted from a sermon's transcript, to check and apply |
| `/admin/meetings` | calling a members' meeting, the register and quorum, opening and closing votes, the minutes |
| `/checkin/screen` | the code screen for the projector: which codes are being called, and to which room |
| `/admin/lifts` | the areas people travel from, the clearance a driver needs to carry a child, and how lifts are going |
| `/admin/weekly-email` | the weekly email: which day, a line at the top, this week's preview |
| `/admin/retention` | how long each kind of personal record is kept |
| `/admin/concerns` | naming the safeguarding leads, and who to contact outside the church |
| `/admin/occasions` | baptisms, weddings and funerals: enquiries, booking, preparation, fees, and the registers with certificates |
| `/admin/hire` | hiring out the hall: enquiries, confirming, invoices and deposits, rooms and prices, the agreement, regular hirers and keys |
| `/admin/checkin/kiosks` | the tablets at the door: setting one up with a code, its label printer, signing it out, and family cards for families without the app |
| `/admin/trips` | youth trips: setting them up, leaders and ratios from safeguarding records, sign-ups, the waiting list, funded places and payments |
| `/admin/import` | people, households, gifts and the membership roll from a spreadsheet |
| `/admin/feedback` | problems and ideas people have sent, and answering them |
| `/admin/video-feeds` | importing from YouTube or Vimeo |
| `/admin/plugins` `/admin/branding` `/admin/permissions` | how the site behaves |
| `/admin/api-keys` | keys another system uses to read this one |

## Public site

- **Browsing** — a vertical list of tiles (thumbnail, title, item count),
  Subsplash-style. Categories nest arbitrarily deep (a category's children
  can themselves have children); the homepage shows top-level categories and
  any uncategorized series, each linking one level deeper.
- **Series & video pages** — description, tags, cover image, video playback
  (embedded Bunny Stream player), file downloads, inline playback for audio
  files.
- **Featured/pinned content** — a series can be marked `featured` (used for
  the homepage hero, overriding the recency-based default) or `pinned`
  (sorts first in its listing regardless of position).
- **Tags** — free-form tags on a series, shown as chips, searchable;
  `/tags/[tag]` lists everything with a given tag.
- **Scheduled publishing** — `publishAt`/`unpublishAt` timestamps on
  series/videos/files gate visibility independently of the `published` flag,
  so content can go live or expire automatically without a manual step.
- **Search** — `/search` and the navbar search box rank results by
  relevance (exact/prefix title match outranks a description-only hit)
  across category names, series titles/descriptions/tags, video
  titles/descriptions, and speaker names. Filters narrow results to one
  category and/or speaker, and a sort toggle switches between relevance and
  newest-first. If the exact pass finds no series or no videos, a
  typo-tolerant fuzzy pass runs as a fallback, ranking by Postgres trigram
  similarity so "chruch" still finds "Church" — see the technical note below.
- **Search by meaning** (plugin, off until switched on) — under the search
  results, "Moments in sermons": the places where a sermon speaks to what
  was searched for, even in other words. "What do I do with worry" finds the
  sermon that says "do not be anxious about your life", which a search for
  the word "worry" never would.
  - **Moments, not answers.** Each is a sermon, about where in it ("about
    14 min in" — the link starts the video a little before), and a sentence
    or two in the preacher's own words. Nothing is written on the church's
    behalf: there is no summary and no answer to the question, because a
    model speaking for a church's preaching is a different thing from
    helping somebody find it.
  - **Every quote is checked.** A model chooses the passages and quotes
    them; each quote must appear in the transcript word for word (only
    spacing, capitals and the shape of quotation marks are forgiven) or it
    is replaced by the passage's own opening. Nothing on the screen was put
    in a preacher's mouth.
  - **Times are estimates.** Transcripts are text without timestamps, so a
    moment's time is how far through the transcript its words fall, applied
    to the video's length — close, not exact, and the screen says so.
  - **How it finds them**: Claude suggests words a preacher might say about
    the question; the newest sixty sermons whose transcripts use any of them
    are cut into passages of about a minute; the thirty best-matching go to
    Claude, which chooses up to six that genuinely speak to the question.
    Draft, hidden and scheduled sermons are never read.
  - **It waits to be asked.** A button, not part of every search: a fresh
    search costs the church a few cents, and most searches are for a title
    somebody already knows. Signed-in members only, 20 fresh searches an hour
    each, and a daily ceiling for the whole site (`MEANING_SEARCH_DAILY_LIMIT`,
    200 by default). An answer is kept for a week, so the same question —
    however it is typed — costs nothing the second time and doesn't count;
    a sermon taken down or a transcript corrected since is left out of a
    kept answer rather than shown from a stale copy.
  - **What leaves the building**: the question, and passages of transcripts
    of published sermons, members-only ones included, are sent to Anthropic's
    API. Nothing about who asked. The kept answers hold the question and
    which passages were chosen, not who asked; the record used for the
    hourly limit holds who and when, never what, and goes after a day.
  - **Needs** `ANTHROPIC_API_KEY` and the Transcripts plugin — quoting
    transcripts a church has chosen not to show would show them by another
    door. Without either it isn't offered anywhere. When the model declines a
    question or can't be reached, the member is told it isn't working just
    now, never that nothing matched.
- **Ask the sermons** (plugin, off until switched on) — at `/ask`, and
  offered under search results: a member asks "What has our church taught
  about anxiety?" and gets a few short paragraphs drawn only from the
  church's own sermons, each point numbered and linked to the moment it was
  said.
  - **An answer, where Search by meaning gives only moments.** That is the
    difference between the two, and why this is a plugin of its own: a
    church switches it on knowing a model will be writing in its name. The
    model is told to report what was preached ("In *Consider the lilies*,
    Ruth said…") rather than preach, to add no teaching, verses or stories
    that aren't in the passages, and to say so where preachers differ.
  - **Every citation is checked.** The passages go to Claude as search
    results, a sentence to a block, with citations on, so each point comes
    back with the sentences it rests on. A citation must name a passage that
    was sent and appear in it word for word, or it is dropped. **An answer
    that cites nothing that checks out isn't shown**: the member is told the
    sermons don't seem to speak to it, with a link to search instead.
  - **Sources are the preacher's words**, under the answer, each linked into
    its video at about the moment ("about 14 min in", estimated as in Search
    by meaning). The page says the answer was written by an AI model, can get
    the emphasis wrong, and that anything that matters is worth talking to
    a pastor about.
  - **Hard questions.** If a question suggests somebody may be in danger, the
    answer starts by encouraging them to talk to someone today. If the model
    declines a question, the member is pointed to a pastor rather than told
    it's broken; the server-side fallback re-runs a declined request on
    another model first, since people bring grief and despair to a page like
    this and a safety check sometimes declines exactly those.
  - **How it finds the passages**: as Search by meaning does — words a
    preacher might use, the newest sixty sermons using them, the best twenty
    passages of about a minute, no more than three from one sermon. No
    passages means no call for an answer. Draft, hidden and scheduled
    sermons are never read.
  - **Cost and limits.** A fresh question makes two calls (words to look for,
    then the answer), a few cents together at the default model. Signed-in
    members only, a button rather than a link, 10 fresh questions an hour
    each, and a daily ceiling for the whole site (`ASK_SERMONS_DAILY_LIMIT`,
    100 by default). An answer is kept for a week, so the same question,
    however it is typed, costs nothing the second time; each is shown from
    the videos as they are, so a sermon taken down since drops out of it. The
    kept answer records which model wrote it and the tokens used.
  - **What leaves the building**: the question, and passages of published
    sermons' transcripts with their titles and preachers, to Anthropic's
    API. Nothing about who asked. The kept answer holds the question, not who
    asked; the count used for the hourly limit holds who and when, never
    what, and goes after a day.
  - **Model**: `ASK_SERMONS_MODEL`. The default is the most capable Opus,
    which needs the API account to allow 30-day data retention;
    `.env.example` names the one to use under zero data retention.
  - **Needs** `ANTHROPIC_API_KEY` and the Transcripts plugin. Without either
    it isn't offered anywhere, and the menu link appears only for signed-in
    members when it will work.
- **Speakers** — an admin-managed directory of preachers/presenters
  (`/speakers`, `/speakers/[slug]`), attachable to a video from the video
  manager; a speaker's page lists their published, viewable videos.
- **Scripture references** — free-form Bible references on a video (e.g.
  "John 3:16-18"), shown as chips and browsable at `/scripture` (an index of
  referenced books) and `/scripture/[book]`.
- **Live streaming** (plugin) — an admin-scheduled `LiveStream` pointing at
  an already-hosted embed (YouTube, Boxcast, etc. — Bunny Stream has no live
  ingest). `/live` shows the current stream when one is live, a countdown to
  the next scheduled one otherwise, and a site-wide "Live now" banner appears
  on the homepage and in the nav while a stream is live. Publishing a stream
  sends a push notification, same as a new video.
- **Continue watching / recently added** — a periodic heartbeat approximates
  watch position (see note below) and powers a homepage "Continue watching"
  row with resume-from-where-you-left-off; a "Recently added" row shows the
  newest published series.
- **Trending** — a homepage "Trending this week" row of the series with the
  most logged views in the last 7 days (gated by the View counts plugin,
  which now also logs timestamped view events, not just the all-time counter).
- **Admin-configurable homepage rows** — an admin can turn any homepage row
  on/off, rename it, and reorder it, plus add curated rows pointing at a
  specific category or tag. See Admin CMS below.
- **Up next** — a panel under a video showing the next episode in its series,
  with an autoplay toggle (persisted per-browser) that best-effort advances
  once the current video's known duration elapses — see the technical note
  below on why this isn't a real "ended" event.
- **Scheduled premieres** — a video can be marked as a premiere with a future
  publish time: unlike a normal scheduled video (fully hidden until then), a
  premiere's page is visible early with a live countdown to the exact
  publish time, then swaps to the real player automatically.
- **Related content** — series pages show "More like this" (same category,
  then shared tags); video pages show "More from this series" or "You might
  also like" for standalone videos.
- **Audio has the controls a phone expects** — playing a talk or a hymn puts
  its title, its series and its cover on the **lock screen**, with play,
  pause, a scrubber that actually moves, and skip buttons (15 seconds back,
  30 forward). A **sleep timer** (15/30/45/60 minutes) stops it on a
  wall-clock deadline, so pausing to answer the door doesn't extend the
  night, and a **speed** control sits beside it. The lock screen is claimed on
  play rather than on load, so a page listing eight talks doesn't have eight
  players fighting over it.
  - This is also where the **default playback speed** from `/profile/settings`
    finally applies. It was stored and shown as a reminder because Bunny's
    embed takes no such parameter — a reason that never applied to audio,
    which is our own element.
- **Backgrounding on Android pauses playback** — minimizing the app stops
  the audio; Android's media notification then resumes it with one tap, and
  from there it keeps playing in the background. That resume notification
  has always worked and isn't something this app implements — the browser
  provides it for any playing media. Automatically resuming instead has
  been tried and does not work; see the Technical notes.
- **Cast to TV** — AirPlay needs no code from this app: Safari shows its own
  AirPlay control for any actively-playing `<video>`, including one inside
  Bunny's iframe, since that's a system-level media route. Chromecast is
  different — the default receiver needs a direct, castable file rather
  than an iframe — so a cast button (next to Download, same gate) uses
  Google's Cast Web Sender SDK and reuses the signed MP4 endpoint built for
  Downloads as its media source. **Not verified against a real Chromecast
  device** — there isn't one available in the environment this was built
  in; check it on a preview deploy with an actual receiver. (Bunny's own
  embed turns out to support both natively — `chromecast=true` and
  `disableAirplay` — discovered after this was already built.)
- **Sequential unlock** — a per-series "require watching in order" toggle
  locks a video until the previous one (by position) is marked completed in
  the viewer's watch history. Anonymous viewers are never locked out (no
  progress tracking without an account).
- **Feeds** — `/feed.xml` (site-wide RSS of recently added series) and
  `/series/[slug]/podcast.xml` (iTunes-compatible podcast feed of a series'
  audio files, skipped for member-only series since podcast apps can't
  authenticate).
- **Sitemap** — `/sitemap.xml` lists published categories and series,
  guest-visible videos, and every distinct series tag, so search engines
  don't have to discover pages by crawling links alone. Member-only videos
  are left out (as in every public video listing); member-only categories
  and series are included, matching how they already list publicly behind a
  "Members" badge.
- **PWA** — installable (Add to Home Screen / desktop install prompt) with
  a minimal service worker; see the PWA section below.
- **Per-page metadata** — video, series, category, and speaker pages set
  their own title, description, and Open Graph/Twitter card image (video
  thumbnail, series/category cover, or speaker photo) instead of sharing one
  site-wide `<title>`, so links shared to chat apps and social media preview
  with the real title and image. A member-only page a visitor can't view
  gets a generic "Members Only" title and no image, matching what the page
  body itself withholds from a non-viewer.
- **Breadcrumbs** — video, series, and category pages show a visible
  Home / parent / current-page trail at the top (replacing the old bare "←
  back" link on video and, when unlocked, category pages). The same items
  also build a schema.org `BreadcrumbList`, an invisible `<script
  type="application/ld+json">` tag search engines read for rich-result
  breadcrumbs — it's not shown on the page itself, the visible trail is.
- **Structured data (JSON-LD)** — video pages also emit a schema.org
  `VideoObject` (title, description, thumbnail, upload date, duration,
  embed URL) for Google's video rich results. Skipped, like the breadcrumbs
  above, for content the current visitor can't view.

## Member features (optional plugins — see Plugins below)

- **Favorites** (`/favorites`) — bookmark a series or video.
- **Watch later** (`/watch-later`) — a separate queue from Favorites.
- **Comments** — discuss a series or video, one level of replies deep;
  authors can delete their own comments and replies, moderators can delete
  any (see Permissions). Any other logged-in member can **report** a
  comment; reported (and moderator-hidden) comments surface in the
  `/admin/comments` moderation queue, where a moderator can hide (without
  deleting) or delete them — see Admin CMS below.
- **Ratings** — a 1-5 star rating on a series or video; average and count
  shown to everyone, the stars are only clickable when logged in.
- **View counts** — a simple counter shown on series/video pages.
- **Social share** — copy-link and share-to-X/Facebook buttons. Video pages
  also get a "Share at" mm:ss field that copies a link back to that moment
  (`?t=<seconds>`, read on load to seed the player's start time — takes
  priority over the viewer's own resume position), and each chapter in the
  player gets its own 🔗 copy-link button using that chapter's timestamp.
  There's no "share from where I'm currently watching" yet — Bunny's embed
  does support reading live playback position via Player.js, just not
  wired up for this.
  - **Hymns and books share too.** A hymn is the thing in this app most worth
    sending somebody — "we're singing this on Sunday" — and had no way to be
    sent. The same buttons now sit on a hymn's page and a book's, and the
    reader's bottom bar has a **Link** button for the hymn open in front of
    you. That one links by *number* (`/books/<id>?hymn=214`) rather than by
    page, because a page number means nothing to somebody holding a different
    edition and stops meaning anything here the moment the book is re-scanned;
    only an unnumbered spot falls back to its page.
  - Not offered on a members-only hymn or book: a link a stranger can't open
    is worse than no button.
- **Announcements** — a dismissible (per browser session) site-wide banner,
  optionally scheduled (start/expiry time) and targeted to guests, members,
  or everyone.
- **Notifications** — opt-in Web Push, sent when an admin publishes a video.
  Each member picks a frequency on `/profile`: **Instant** (the default)
  pushes the moment content publishes, **Daily digest** queues notifications
  and delivers one batched push a day via a scheduled job. The selector only
  appears while this plugin is on. A member can also opt into an **email**
  copy of the same notifications — a separate, always-instant channel
  (independent of the push frequency choice) that reaches members without a
  push subscription at all; see the technical note below.
- **Subscriptions** (`/subscriptions`) — follow a series or category; when a
  followed series publishes a new video, its subscribers get a push
  notification (in addition to, and independent from, the general
  Notifications plugin above). Each subscription has a mute toggle that
  keeps the follow but skips push notifications for it.
- **Playlists** (`/playlists`) — member-created, ordered, reorderable video
  collections, separate from the single site-wide Watch Later queue. A
  playlist can be made shareable ("Make shareable"), which lets anyone with
  the link view it read-only at `/playlists/[id]` without logging in —
  otherwise it's only visible to its owner.
- **Likes / dislikes** — a thumbs up/down on a series or video, shown
  alongside (and independent from) the 1-5 star Ratings plugin.
- **Watch history** — gates the `/recently-played` page and its bottom-nav
  tab, matching the toggle pattern of the other member features.
- **Profiles** — lets a member set a display name, shown instead of their
  Auth0 account name in comments and the navbar. Blank falls back to the
  Auth0 name, then the email. The field lives on `/profile/settings`; the
  profile area itself is always available (see The profile area below), since
  it also holds the inbox, shared links, and account settings.
- **Share links** — lets a member create a revocable link to a series or
  video, either public or emailed to named people. See Share links below.
- **Downloads** — lets members save videos to their device and watch them
  with no connection. See Downloads below.
- **Book reader** — opens PDF and EPUB files in an in-app reader rather than
  only offering them as downloads. See Book reader below.
- **Chapters** — an admin-managed, ordered list of named timestamps on a
  video; the video page shows a jump-to-section list underneath the player.
  Clicking a chapter reloads the embed starting at that timestamp (Bunny's
  iframe has no seek API — see the technical note below).
- **Transcripts** — a full-text transcript per video, shown in a collapsible
  panel; when this plugin is on, `/search` also matches against transcript
  text (weighted below a title/description match). Pasted by an admin, or
  **written automatically**: see below.
- **Recommendations** — a homepage "Because you watched X" row for logged-in
  members, anchored on the series of their most recently watched video and
  reusing the same same-category/shared-tag logic as related content.
- **Sermon note sheets** — the fill-in-the-blank sheet handed out at the door
  in a great many churches, as a page in the app. An admin writes the outline
  as plain text with three or more underscores marking each gap; the
  congregation fills it in while the talk is going on, and keeps their copy.
  - **Saved as it is typed**, not on a button: somebody filling this in is
    listening to something else at the time, and a Save they forget is the
    whole sheet lost.
  - A gap is identified by its position, so an outline edited afterwards can
    leave an answer against a gap it was never written for. Rather than guess,
    the sheet **says it has changed** — the version it was filled in under is
    stored with the answers.
  - Signed-out visitors get the sheet to read, print and copy; keeping answers
    needs an account, and it says so.
- **Sermon notes** — a member's own private, timestamped notes on a video
  (e.g. "12:03 — great point about grace"), added while watching and
  exportable as a plain text file. The timestamp is manually entered, the
  same limitation as Chapters (see the technical note below).

## Watch progress extras

- **Mark as watched** — a manual toggle on the video page sets or clears
  `WatchProgress.completed` directly, independent of the heartbeat
  approximation — useful when a member watched elsewhere, or the heartbeat
  missed the very end. Affects the same completion flag that gates
  sequential unlock and feeds the watch-through-rate analytics.

## The profile area (`/profile`)

One account area, the same on the web and in the installed PWA, reachable
from the navbar and from a **Profile** tab in the mobile bottom nav (with an
unread badge). Five sections:

- **Overview** — what's waiting: unread count, active shared links, and
  shortcuts into favorites/playlists/watch later/recently played.
- **Inbox** (`/profile/inbox`) — every notification the site has sent this
  member, kept as `Notification` rows written alongside each push/email send.
  It fills up whether or not push was ever allowed, so it works as the
  catch-up record on a device that never got the notification: mark one or
  all read, open the linked content, delete individually or clear the lot.
  The push permission toggle sits at the top of this page.
- **Shared links** (`/profile/shared-links`) — every link this member has
  handed out, with its status, recipients, open count, and a Revoke button.
- **Downloads** (`/profile/downloads`) — the Wi-Fi-only vs Wi-Fi-or-mobile-data
  preference (stored per device, live now) and a placeholder download list;
  offline playback itself is still to come.
- **Settings** (`/profile/settings`) — two groups, in this order:
  - **This device** (localStorage, works logged out, differs per device):
    **Theme** (System/Light/Dark), **Language** (English only for now, the
    selector is disabled), **Autoplay**, and **Default playback speed**.
  - **Account** (applies wherever they log in): display name (Profiles
    plugin), notification frequency and email opt-in (Notifications plugin),
    phone number and announcement consent.
  - **Your data**: **Download my data**, then **Delete account** — the two
    halves of the same decision, deliberately next to each other.

Notes on the device settings:

- **Theme** is a `dark`/`light` class on `<html>`, stamped by a blocking
  inline script (`THEME_INIT_SCRIPT`) before first paint so the page never
  flashes the wrong theme; a `ThemeSync` client component keeps "System"
  following the OS while the page is open, and picks up changes made in
  another tab. Tailwind's `dark:` variant is redefined to key off that class
  (`@custom-variant` in `globals.css`), with the old `prefers-color-scheme`
  media query kept as a no-JS fallback.
- **Autoplay** genuinely starts the video and drives the "Up next" roll-on —
  the toggle in the Up next panel is the same preference, not a second one.
- **Default playback speed** is stored and shown as a reminder under the
  player, but can't be applied automatically: Bunny's embed takes no
  playback-rate parameter, and Player.js's documented methods don't cover
  setting one either (see the technical notes).
- **Delete account** requires typing the account's own email address, then
  hard-deletes the `User` row — every relation cascades (comments, notes,
  playlists, favorites, watch progress, push subscriptions, share links they
  created) and the browser is sent to `/auth/logout`. The only trace left is
  the audit-log entry, which stores an email rather than a foreign key. The
  last remaining admin is refused, since that would leave nobody able to
  grant access again.

### Download my data (`GET /api/profile/export`)

One JSON file holding everything the app knows about the member who asked
for it, saved as `marine-team-<name>-<date>.json`. It is the counterpart to
deleting an account: leaving shouldn't mean losing four years of sermon notes,
and "what do you actually hold on me?" deserves an answer that isn't an admin
running queries by hand.

Not behind a plugin. Every other member-facing feature here can be switched
off by an admin; this one answers a question a member is entitled to ask, so
there is no switch for it.

What's in it: the account row and its sign-in methods; favorites, watch later,
follows, playlists, ratings, reactions and watch history; reading positions,
highlights and bookmarks; sermon notes and outline answers; comments and the
reports they filed; teams, rota assignments and unavailable dates; event
sign-ups; form and connect-card submissions; prayer requests they wrote;
small groups; notifications and announcements they were sent; live-chat
messages; push and television devices; share links; and every access grant
held against their name.

Three rules decide the rest, and they pull against each other:

- **Completeness.** If a row is keyed to the member, it's in the file. A
  partial export is worse than none, because it looks complete.
- **Nobody else's data leaves with it.** Most of what a member touches here is
  shared. So a comment carries `isReply: true` but not the comment above it; a
  prayer they interceded for is a request id and a date, not somebody's words;
  a group's address follows `canSeeAddress` from `lib/groups.ts` — the *same
  function* the group's own page uses, so being on the waiting list gets an
  area and no house, and the two rules can't drift apart. The moderator who
  hid a message and the staff member who sent an announcement aren't named.
- **No live secret goes into a downloaded file.** An export gets emailed to a
  laptop and forwarded to a solicitor. Web Push keys, television tokens and
  share-link password hashes are capabilities, not facts, and stay out. Push
  devices are listed by their push service (`https://fcm.googleapis.com`)
  rather than the endpoint that would let a reader push to that phone.

Two guards keep it that way. `assertExportSafe` walks the finished document —
arrays included, since an export is almost all lists — and **throws** rather
than filtering if a forbidden key appears anywhere: a credential reaching that
point means a query changed, and stripping it silently would hide that. And a
test reads `data-export-query.ts` as text, asserting every Prisma call is
scoped to one `userId` and that the file never uses `include:` — a `findMany`
that forgets its `where` exports the whole congregation, and does it quietly.

Rate-limited to two exports a minute per member (counted from the audit log,
which also records each one), since it is the most expensive thing any
logged-in member can ask for.

## The read API (`/api/v1`)

Another system reading this one: a noticeboard in the foyer, a spreadsheet, the
main church website, a migration off some other platform. Until now the answer
to "can I get our own data out" was an admin running queries by hand.

**Everything is a read.** There is no way to change anything through the API in
v1, and that is a deliberate order of work rather than an oversight: a token
that can rewrite the diary is a much bigger decision than one that can read it,
and shipping the read half first means nobody has to make both at once.
`/api/v1` says so in its own response.

- **A key is a password a machine keeps in a config file**, so it is treated
  like one. Only its SHA-256 is stored, it is shown once at `/admin/api-keys`
  and never again, and the list afterwards shows a prefix (`mt_live_A1b2C3…`),
  who made it and when it was last used — the three things anybody wants after
  deciding one has leaked. Revoking keeps the row, so the record survives the
  key.
- **Scopes, with no hierarchy.** `events:read` gives you "forty people are
  coming"; `events:registrations` gives you their phone numbers, and one does
  *not* follow from the other. The two scopes that carry personal data are
  badged as such on the form, because a form that describes them in the same
  tone as the rest is a form where both get ticked without thinking.
- **A group's address has no scope at all.** It is not that you need a special
  one — there is no combination of ticks that returns it, because an address
  travels only with a leader's yes and a machine cannot be given one. The
  member list is out for the same reason: a directory of groups is a different
  thing from a directory of who is in which home group.
- **`assertNoSecrets` is the last thing before the bytes leave**, and it is the
  same guard the member data export uses, from the same list. Both are places
  where a query quietly changing shape becomes a leak; one list is what stops
  the two drifting apart. It **throws** rather than filtering, because a
  credential reaching that point means a query changed.
- **Content comes back including drafts and members-only items**, with flags. A
  key is the organisation reading its own catalogue, and hiding half of it
  would make the API useless for the reporting and migration jobs it exists
  for. What a *visitor* may see is a different question, answered on the pages.
- **Cursor paging, not offset.** Rows are added while a caller reads, and
  `?offset=50` silently skips or repeats whatever moved across the boundary. A
  page asks for one row more than it needs, which is how "is there another
  page" gets answered without a `COUNT` over the whole table.
- **120 requests a minute per key**, counted in a *single* `UPDATE` rather than
  a read followed by a write. Under 30-way concurrency the atomic version
  serves exactly the number of requests that were left; the read-then-write
  version served **60 where 30 remained**. A refused request still counts,
  since it still cost a lookup.
- **`GET /api/v1` needs no key** and describes the whole thing — scopes,
  endpoints, filters, paging, limits. An API whose own documentation needs a
  credential wastes the first five minutes on the wrong problem.

Endpoints: `/me`, `/categories`, `/series`, `/videos`, `/files`, `/events`,
`/events/{id}/registrations`, `/schedules`, `/calendar-events`, `/groups`,
`/analytics`. Files filter on `addedSince` rather than `updatedSince`, because
`FileAsset` has no `updatedAt` — a file is replaced rather than edited, and
calling it the same thing would let a sync job believe it had seen every
change.

## Share links

A revocable, tracked link to one series or video, opened at `/s/[token]`.
Unlike copying the page URL, the sharer keeps a list of what they've handed
out, sees how often each link has been opened, and can switch any of them off.

- **Who can share, and the members-only override.** Overriding the gate is
  **opt-in per link** — a checkbox on the share form, not a consequence of who
  is sharing. Three outcomes, enforced in `shareLinkPolicy`:
  - Content that is already public to anyone: **any logged-in member** can
    share it (with the Share links plugin on). There's nothing to override, so
    the checkbox doesn't appear.
  - Gated content (`memberOnly`, or restricted to viewer groups/users) with
    **no** override: any logged-in member can share it. The link is a plain
    tracked link — it only opens for someone who already has access, which is
    what makes "here's the one I was watching" safe between two members.
  - Gated content **with** the override ticked: only an **admin** or someone
    holding the **`share_content`** capability, and their link carries a real
    access grant. This is how one guest gets into a members-only series
    without loosening it for anyone else. The capability can be granted
    site-wide or scoped to a category/series, so a group can be given sharing
    rights over just their own section — and a scoped holder is still refused
    an override outside that scope.

  The capability is permission to override, never an automatic one: an admin
  who leaves the box unticked sends an ordinary link. Links carrying an
  override are badged **"Grants access"** in both listings.
- **Optional password.** Any sharer can add a passphrase to a link (at least
  6 characters), independent of public vs private — so a public link can be
  "anyone with the link *and* the password". Opening it lands on
  `/share/unlock/[token]`, which asks for the passphrase before the link
  redeems; getting it right is what sets the cookie, so nothing is granted and
  no open is recorded until then. Once unlocked, that browser isn't asked
  again. Stored as a salted scrypt hash (`src/lib/share-password.ts`), never
  returned to any client — not even to the sharer, who can't be shown it again
  — and never included in the recipient email, which only mentions that a
  password is needed. Ten wrong guesses inside 15 minutes and the link stops
  answering for 15 minutes; the tally is kept on the row (serverless has no
  shared memory, same reasoning as `src/lib/rate-limit.ts`) and clears itself
  on success or once the window passes. To change a password, revoke the link
  and make a new one.
- **Public vs private.** A public link opens for anyone holding it, logged in
  or not. A private link is addressed to specific emails: each recipient is
  emailed their link (and gets an inbox notification if they already have an
  account), and opening it requires being logged in as that address — so
  forwarding it on doesn't hand over access.
- **How the grant works.** `/s/[token]` validates the link, records the open,
  and stores the token in an httpOnly `share_access` cookie before
  redirecting to the content — so the recipient keeps access as they browse
  the rest of the series instead of losing it on the first click. The cookie
  holds tokens only, never a grant: every request re-checks each one against
  the DB (revoked? expired? right recipient?), so a revoke takes effect
  immediately even for a browser that already holds the link.
  `canViewSeries`/`canViewVideo`/`getViewableVideoIds` consult the resolved
  grants first, which is also what makes a shared link work for someone with
  no account at all.
- **Where to share.** A "Share a link" panel on any series/video page the
  member is allowed to share, which also lists their existing links for that
  content. `/admin/share-links` (visible to admins and `share_content`
  holders) lists **every** link on the site with its owner, filters by
  active/revoked, revokes any of them (audited), and can create a link for
  any series or video without navigating to its page.
- **Expiry and revocation.** Optional expiry of 1–365 days; revoking sets
  `revokedAt` rather than deleting the row, so a dead link stays visible in
  both lists. Recipients of a link that no longer works land on
  `/share/unavailable`, which says specifically whether it was revoked,
  expired, or meant for another account.
- **Limits.** Only published, visible content can be shared (an unpublished
  or trashed item wouldn't resolve on its own page either). Members are
  capped at 20 new links an hour. Withdrawing someone's `share_content`
  capability does **not** retroactively kill links they already created —
  that's what the admin list and its Revoke button are for. A link's password
  and expiry can't be edited after the fact; revoke and re-share instead.

## Downloads

Offline viewing: a member saves a video to their device and it plays with no
connection at all. Four independent controls decide whether the ⬇ Download
button appears under a video, and **all** of them have to pass.

1. **The feature** — the Downloads plugin, site-wide at `/admin/plugins`, with
   the usual per-category override (turn it off for one branch of the tree and
   everything under it loses downloads).
2. **The content** — a three-way **Downloads** setting on every category,
   series, and video: *Inherit*, *Allow*, or *Block*. The most specific wins:
   video, then its series, then the nearest ancestor category that has an
   opinion, then allowed. Three states rather than a checkbox because "not
   set" has to differ from "off" — a series left inheriting follows its
   category *later* too, when that category changes. Set it on the category
   and series edit pages; on `/admin/videos` it's a per-row button that cycles
   Inherit → Allowed → Blocked.
3. **The people** — `/admin/downloads` chooses between *any member* and *only
   certain groups or people* (permission groups and/or named individuals, the
   same shape as a restricted item's viewer grants). Admins can always
   download.
4. **The platform** — the same page picks *web and installed app*, *installed
   app only*, or *web only*, so a church can keep offline files to the PWA
   where they belong.

None of this can widen access: `/api/downloads/[videoId]` calls `canViewVideo`
first, so a member can only ever download something they could already watch.
The platform is the one thing the client asserts (only the browser can see
`display-mode: standalone`), which is why it's a placement rule rather than a
security boundary — it never affects *who* or *what*, only *where the button
shows*.

How a download actually works:

- The API hands back a short-lived **signed MP4 URL** (the same CDN
  token scheme the thumbnails use, 30-minute TTL) at the best resolution Bunny
  actually generated — never a guessed height. This needs **MP4 Fallback**
  enabled on the Bunny Stream library, and only for uploads made *after* it
  was turned on — HLS segments can't be handed to a `<video>` for offline
  playback, and Bunny doesn't retroactively generate MP4s for older videos.
  `resolveMp4Source` (`src/lib/download-source.ts`) reads Bunny's per-video
  `hasMP4Fallback` / `availableResolutions` (cached on the `Video` row, synced
  by the sync-status routes) rather than assuming a fixed height, and returns
  one of several specific reasons — no fallback generated yet, nothing at or
  under the configured resolution cap, the CDN rejected the request (403 —
  almost always a token/pull-zone setting, not a missing file), or the file
  really is missing (404) — so a misconfigured library reads differently from
  an unencoded rendition, which reads differently from a video nobody's
  re-uploaded since enabling the setting.
- The browser streams the file into **Cache Storage** with a progress bar,
  under a `/offline-video/<id>.mp4` key on our own origin. The service worker
  answers those URLs from the cache — including **range requests**, so seeking
  works — which is what lets an ordinary `<video>` element play with the
  network off.
- The download cache is deliberately excluded from the service worker's
  activate-time cleanup, so shipping a new version never wipes someone's
  saved videos.
- Everything about *what* is downloaded is per device and never leaves it: the
  file list lives in the browser's own storage, so the server can't tell you
  what's on your phone, and downloads don't follow you to another device.
- **Opening the app with no connection lands on the downloaded videos, not a
  browser error.** The rest of the site is intentionally never cached (it's
  dynamic and often auth-gated), which means a plain page load with no network
  — including the installed PWA's own `start_url` on a cold launch — has
  nothing to serve and would otherwise hit the OS's own "you're offline"
  screen, with no way to reach a video already saved to the device. `public/
  offline.html` is the one exception: a static, unauthenticated, data-free
  page precached at service-worker install time. It reads the same
  `localStorage` download index this feature already writes and plays
  straight out of Cache Storage — no server round trip. The service worker's
  `fetch` handler serves it for any navigation whose network request fails
  (`event.request.mode === "navigate"`, caught and swapped for the cached
  fallback); everything else still goes to the network first, so this never
  makes a page look stale.

Members manage it all at `/profile/downloads`: whether downloads are available
to them (and why not, if not), the Wi-Fi-only vs mobile-data preference, how
much space is used against the admin's suggested cap — **videos and books
together**, since they share the device and a hymnal is often the largest
thing on it, with the browser's own quota shown beside it where the browser
will report one — and per-video **Play offline** / **Remove**. The list self-heals — browsers evict caches silently
under storage pressure, so entries whose file has vanished are dropped on
load rather than offering playback of something that isn't there.

### Books on the device

A hymnal can be saved the same way, and then read with no connection at all.
**Save for offline** on a book's page (`/books/[fileId]`) stores it; the same
page's **Remove** takes it back off, and `/profile/downloads` lists every book
this device is holding. Gated by the same **Downloads** plugin as video, with
the same per-category override, and then by the member choosing to save a
particular book.

Saved books are checked against the live ones whenever you're on their page
or on `/profile/downloads`: a book that has been replaced, or a hymnal whose
lyrics have been corrected, is marked **Update available**, and one that is no
longer available to your account says so. The check is deliberately cheap — a
PDF is asked for a single byte with a conditional request, so an unchanged
book answers with nothing at all — and nothing is ever removed automatically:
a saved book leaves a device when you say so.

Saving stores three things, because reading a hymn offline needs all three:

- **The file**, streamed into Cache Storage under `/offline-book/<id>.pdf`,
  fetched through the app's own content route so access is checked exactly as
  it is for reading the book online.
- **The contents list**, read out of the bytes that were just downloaded
  rather than fetched all over again. Without it there is no way to find hymn
  214 with no connection, which is most of the point.
- **The reader itself.** The offline screen is a static page with no
  application bundle behind it, so it has no way to render a book unless the
  library is already on the device: pdf.js for a PDF, epub.js (with JSZip,
  which its build expects as a global) for an EPUB. They're copied out of
  `node_modules` into `public/` at install and build time
  (`scripts/copy-offline-viewers.mjs`, so they stay the versions
  `package.json` pins) and fetched once, when the first book that needs one is
  saved — a library of EPUBs never pulls pdf.js's 1.7MB.

**Both kinds of book the reader opens can be saved** — a PDF and an EPUB
alike. What differs is the fallback when the library can't be loaded: a PDF
can be handed to the browser's own viewer, while no browser renders an EPUB
on its own, so that offers the file for whatever reading app the device has.

A **hymn-per-file** book — one whose hymns are separate files rather than one
PDF — is saved from its own page, and stores something different: there is no
document to keep, so what goes on the device is the list of hymns with their
lyrics. Offline it reads as the book does online — hymns in printed-page order
under their group headings, a find box that matches a number, a title or a
line of the lyrics, and Back/Next stepping hymn to hymn. Two things follow
from what it stores: hymns with **no lyrics text aren't saved** (offline they
would be blank pages, since the file behind them isn't stored), and because
lyrics get corrected long after a scan would have settled, the button offers
**Update** as well as Remove.

### Searching a hymnal section

The hymns of a scanned hymnal exist only in that PDF's embedded bookmarks, so
they were invisible to search: a category with six books offered six books and
no way to ask which one has the hymn you want.

An admin fixes that once per book, with the same pass that draws the covers
(**/admin/files → Index books**): it opens each PDF, resolves its contents to
page numbers and stores them. After that:

- **The section's own page carries a search box** across every indexed book in
  it — by name, by the number on the board, or by a line of the hymn —
  answering as you type, with each result opening the reader at that page.
- **The site-wide search finds them too**, listed with the hymns that have
  their own lyrics page under **Hymns & books**.
- Section headings ("Advent", "Communion") are searchable as well: they have a
  page like anything else, and are worth going to.

Two things follow from how it's stored. Pages are kept as **PDF pages**, like
every other stored position in a book, so correcting a book's page offset
relabels every result without reindexing. And a book that has never been
indexed simply isn't in the results — the box doesn't appear at all in a
section where nothing has been indexed, rather than looking broken.

#### When a PDF has no bookmarks

Most cheaply scanned hymnals have none: the file is six hundred images and
nothing else, so the indexing pass finds nothing and the whole section stays
without a search box. The contents are printed in the front of the book, so
they can be typed instead — **Type contents…** in a file's Details panel in
`/admin/files`.

One hymn a line: its label, then the page it starts on. `214 Amazing Grace |
230` — a tab or a pipe separates them, and so does the last number on the
line, so a column pasted out of a spreadsheet works as it is. Indent two
spaces to put hymns under a section heading. Pages are the ones **printed in
the book**; the book's page offset is applied for you, and `pdf:2` names a
page of front matter, which has no printed number.

A line that can't be read is listed with its number rather than dropped — a
silently missing hymn is the failure this exists to fix — and the box counts
what it will save as you type. It opens an already-indexed book too, so a
bookmark reading "214 Amazing Grac" can be corrected without re-scanning
anything; what comes back is written exactly as it was stored, nesting
included. The bookmark-reading pass will not overwrite a typed list with an
empty one.

#### A hymn's credits

Five fields sit beside a hymn's words, in the same two places the words do —
a file's Details panel for a hymn that is its own file, the **Hymn lyrics…**
picker for one inside a book: **CCLI number**, **words &amp; music**,
**copyright line**, **key** and **tempo**.

- The **copyright line is shown on the projector**, small, at the foot of the
  screen, for as long as the words are up. Not with the controls, which fade
  after three seconds — a licence requires the line to be visible *while* the
  words are, and something that disappears on its own doesn't meet that.
- The key and tempo are for whoever is playing, and show on the hymn's page.
- The CCLI number is what the report below is for.

#### What we sang, for a licence return

`/admin/services → What we sang` counts every song in a service plan dated
inside a window, and how many services it was sung in — the shape a licence
return asks for — with its CCLI number, author and copyright beside it, and a
CSV export.

Counted from the plans rather than from what anybody looked up: a plan is the
record of what was actually sung, where a hymn opened on a phone on Tuesday
isn't. **Every plan in the window counts, published or not** — a draft that
never got published was still sung if it has a date, and under-reporting a
licence return is the worse mistake. A song with no CCLI number shows an empty
cell rather than being left out: that blank is the thing somebody has to go
and look up before the return can be filed.

#### Words for a hymn inside a book

A hymn that is its own file keeps its lyrics on its row. A hymn inside a
six-hundred-page scan has no row of its own, so its words had nowhere to live
— and a service built from book numbers offered no **Present** button at all.

**Hymn lyrics…**, in the same Details panel, is a picker over the book's
indexed contents: find the number, paste the words, move on. Typing six
hundred hymns isn't the expectation; typing the twenty a congregation actually
sings is.

The words are kept against the **book and the hymn number**, not against the
contents row — so re-indexing the book, re-scanning it, or retyping its
contents doesn't lose them. The trade is that an unnumbered entry has nothing
to key on and can't have words stored. Once typed, a hymn:

- offers **Present** on the book's contents page and on every service plan row
  that names it, not only the first one — a hymn gets sung out of order;
- is found by **a line of its words**, in the section box and in the
  site-wide search, with the line that matched shown under it.

#### Reading a scanned book's text

Search-in-the-book and read-aloud both work off a PDF's text layer, and a scan
has none — so on most hymnals they quietly did nothing. **Read this book's
text…**, again in Details, reads every page: from the file's own text layer
where there is one, and by OCR off the image where there isn't.

- A typeset book is read in seconds. A scan takes a few seconds a page, so a
  hymnal is the better part of an hour — leave the tab open.
- **Stop whenever you like.** Pages are stored in tens as they are read, and
  starting again carries on from the first page not yet held. A book only
  counts as finished when a run reaches its last page.
- Once read, **searching inside the book** answers from the stored text
  instead of parsing the open document — one request, and it works on a
  photograph. Results read off a scan say so, since OCR misreads a word here
  and there.
- The **section search** uses it too: a page that matches is attributed to the
  hymn it falls inside (the last contents entry at or before that page), so
  what comes back is still a hymn to open rather than a page number. This is
  the only way a hymn nobody has typed the words of is findable by its words.
- Replacing the file throws the reading away with the rest of what described
  the old bytes.

The OCR engine (tesseract.js) is served from this app's own `/tesseract`, not
a public CDN — copied out of `node_modules` at install time like the offline
readers, so it works on a filtered office connection.

### Replacing a book

A re-scanned hymnal is the same book, so it keeps the same row. **Replace the
file**, in a file's Details panel in `/admin/files`, points that row at new
bytes: a small file uploaded straight from the panel, or — for anything past
the app's 4MB upload cap, which a scan always is — an object uploaded to
Bunny Storage and chosen from the same listing the importer uses.

Doing it this way rather than adding the new scan as a new file is the whole
point. Everything that refers to a book refers to its row: where each member
got to, their marks, the `?page=` links on its contents list, its podcast
episode, and every copy saved to a phone. A new row leaves all of that on the
old book with nothing to say it has been superseded.

What it does and doesn't touch:

- The title, series or category, page offset and every other setting stay.
  **Check the page offset** if the new scan's front matter differs — the
  stored page numbers are unchanged, so the printed numbers shown beside them
  follow whatever the offset says.
- Saved places and marks stay, and they are page numbers: a scan with
  different pagination will move where they land.
- The cover, hymn count and indexed contents are cleared, because they
  described the old file — re-run **Index books**. Until then the book's hymns
  are absent from search rather than pointing at the wrong pages.
- A podcast episode is re-copied to the public zone from the new bytes.
- Devices holding this book offline show **Update available** the next time
  they're on its page or `/profile/downloads`.
- The replacement has to be the same kind of book — a PDF for a PDF, an EPUB
  for an EPUB — since every saved place is in that format's own terms.
- The old object stays in Bunny Storage, at its own path (the new bytes never
  overwrite the old ones, or the CDN would keep serving the old file). It
  turns up in the storage importer, where it can be dealt with once the new
  scan has been checked.

### What the offline screen shows

`public/offline.html` is served for any navigation that can't reach the
network, and it is now a small app of its own rather than a list of videos:

- **The same bottom bar the app draws.** The app leaves a snapshot of its
  tabs where this page can read it, so losing the connection no longer loses
  the icons. Sections holding something saved on this device are shown in
  full colour; the icons are the app's own.
- **What is saved, under the icon you tapped.** The page is served *at the URL
  that was asked for*, so it knows whether you tapped Hymnals or Home. Tapping
  Hymnals lists the hymnals — including books filed under a series inside that
  section — and a link straight to a book (`/books/<id>` or `/read/<id>`)
  opens that book.
- **The hymn number, typed.** The same **Go to hymn** box as online, above a
  saved book's contents — the one moment it matters most, since a service
  with no signal is exactly when nobody wants to scroll a list.
- **A book's contents, then its pages.** Entries are listed with the numbers
  printed in the book (the page offset is stored with it), and opening one
  draws that page with pdf.js: swipe left and right, arrow keys, zoom, and a
  bar naming the hymn you are on. Where a browser can't draw the pages
  itself, the book is handed to that browser's own PDF viewer at the right
  page rather than showing a blank sheet.
- **Or an EPUB's chapters**, rendered by epub.js exactly as the in-app reader
  does — scrolling rather than paginated, with the chapter you're in named in
  the bar. The arrow keys and the swipe are registered inside the frame
  epub.js owns, which is where the reading actually happens.
- **Or a hymnal's hymns, then one hymn's lyrics**, for a hymn-per-file book —
  searchable, grouped, and steppable with Back and Next. A link to a single
  hymn (`/hymns/<id>`) opens it directly when its book is on the device.
- **A saved service's running order.** The books are forty megabytes; the
  sheet saying which hymns to open is two kilobytes, and it is the thing you
  need first. Each hymn is listed with its number, its name and any note, and
  a hymn whose book is on this device opens that book at it. One whose book
  isn't says so on the row rather than offering a button that does nothing.
- **Downloaded videos**, exactly as before.

The **in-app** reader survives the connection dropping while it is open, too:
the service worker answers `/api/files/[id]/content` from the saved copy —
but only after the network has actually failed, and only for a book this
device was deliberately given. A cached copy never stands in for an access
check that said no.

## Services

The hymns for a service, in the order they'll be sung. Staff build a plan in
`/admin/services` — a title, a day, a note, and the hymns — and publish it;
members open `/services`, pick the day, and tap straight through to each hymn.
Gated by the **Service plans** plugin.

A plan holds the two shapes a hymn takes in this app (see the Hymnals notes
above):

- **A hymn that is its own file** opens at its lyrics page.
- **A number inside a whole-book hymnal** is written down as the number that
  goes up on the board. The page it lands on is worked out from that book's
  own contents when a member opens it — the browser reading the PDF is the
  only thing that knows which page hymn 214 is on, so the plan links to the
  book's contents carrying the number and the contents page does the rest.

This is deliberately not a playlist: playlists are a member's own, hold videos
and have no date. A plan is one copy that everyone in the building opens, and
it stays a draft until somebody is happy with the order.

A hymn that has since been unpublished, or one a signed-out visitor can't
open, still appears in the order rather than leaving a gap — it is being sung
either way — and says why it doesn't open.

Each row is named by the **hymn**, not the book it is in. A plan item points
at a file and a number, and the file's title is the book's — so an order built
from one hymnal used to read "214 Church Hymn Book, 302 Church Hymn Book". The
book's indexed contents know what 214 is called, so they are asked. A book
nobody has indexed still falls back to its own title.

### Taking the order with you

- **Keep this order offline** saves the running order to the device. It is a
  couple of kilobytes against a hymnal's forty megabytes, so it is worth doing
  on the way out of the house; the books themselves are saved separately, from
  their own pages, and the button says so rather than implying it took them
  too. With no connection, the plan is on the offline screen, and a hymn whose
  book is also saved opens straight to it.
- A running order gets reordered up to Saturday night, so a saved copy is
  checked against the server whenever the page is opened: a plan that has
  changed since says **Order changed — update** rather than being quietly
  wrong in somebody's hands.
- **Print the order** hands the whole thing to paper — the numbers, the names
  and the notes, with the app's chrome, its buttons and its "members only"
  badges left off. Gated by the same **Downloads** switch as saving anything
  else to a device.

### Who is serving (the rota)

A running order says what is being sung; a rota says who is there to do it.
Both live on the same plan.

- **Teams** (`/admin/teams`) are the groups you schedule from — musicians,
  welcome, sound, readers — each with its members and what each of them
  usually does, which is offered as the default when they're scheduled.
- **Building the rota** happens on the plan itself, under the hymns: pick a
  team, pick a person, name the job. **Asking somebody sends them a
  notification** on the same three channels as everything else (push, email if
  they opted in, and the profile inbox that works whatever they allowed).
- **They answer.** `/profile/rota` lists what a member has been asked to do,
  with **Yes, I can** and **Can't make it** — and a decline can carry a
  reason, because a "no" without one just moves the conversation to text
  message. That answer is what the person building the rota sees beside each
  name, and it is the whole difference between a rota and a list.
- **When you're away.** A member can record dates they can't serve. Whoever
  builds the rota is warned that somebody is away *before* they ask — it does
  not stop them asking, because sometimes a rota is a conversation.
- **On the service page**, the people serving are listed for everyone who
  opens it — but **only those who have said yes**. An outstanding ask is a
  conversation between two people, not a notice board.

An unanswered ask stays on a member's rota page even after its date has
passed: it doesn't stop being unanswered because the day went by.

## Schedules (`/calendar`)

The other kind of rota, brought over from the calendar app: any number of
recurring schedules — Breakbread, Welcome, Sound, Senior Visit — read by
people who never log in, and fed either from a Google Sheet somebody already
maintains or from the admin interface here.

Deliberately separate from the service rota above. That one puts **accounts**
against a service's running order. This one puts **names** against recurring
rotas, and most of those names have no account and are not going to make one.
Gated by the **Schedules** plugin.

### For everybody — and what is only for members

- **The dates are public; the names need a sign-in.** Which rotas exist, on
  what days, with what notes and where — anyone with the URL. *Who* is on them
  — members. The calendar app this came from published every name to anyone,
  and ported as-is that sat oddly beside a directory that needs opt-in *and*
  sign-in before a name appears. Now the rule is the same as everywhere else
  here, and it is enforced the same way: a signed-out reader is handed events
  with nobody on them (`lib/schedules/visibility.ts`), not events with names
  to be hidden. `/api/people` is a 403 without a session; the event and
  snapshot endpoints strip people and refuse a `personId` filter.
- **Choose your name once**, signed in: it is a preference on that device,
  like the theme, so it differs between your phone and the church laptop.
  "Everyone" is a first-class answer.
- **What's next**, a **list** by day, or a **month grid**, filtered to one
  schedule with the chip row and to yourself with **Only mine**.
- The page is **not indexed**: even without names it says when the building
  is in use.

### For whoever keeps the rota (`/admin/schedules`)

- A schedule is **managed here** or **fed by a Google Sheet**, and everything
  downstream — the calendar, the API, the reminders — cannot tell which.
  Switching one over later keeps the events already imported, as ordinary
  editable rows.
- **Test connection** shows the first few events exactly as the parser read
  them, plus every row it skipped and why, *before* anything is imported. A
  column mapping is guesswork until you can see what it made of the sheet.
- Two spreadsheet layouts are understood: `Date | Names` with everyone in one
  column, and `Date | Devin | Cindy | …` with a column each marked ×. A cell
  with other text in it doubles as the job ("Bread"). Columns obviously not
  people — Notes, Week, Location, Time — are skipped, so a sheet with a notes
  column doesn't acquire a person called Notes.
- Dates are read forgivingly: `July 10`, `july 10th`, `Sunday, July 12`,
  `7/10`, `2026-07-10` and a real spreadsheet date all work. **A cell nobody
  can read is skipped and reported, never guessed at** — one bad row never
  aborts an import.
- **A failed sync deletes nothing.** If Google is unreachable, what was
  imported before stays exactly as it was, and a payload that hasn't changed
  upstream does no writes at all.
- **People** (`/admin/people`) are names, created automatically as they turn
  up. Spellings that differ only in case, spacing or accents are already one
  person; genuine near-duplicates ("Dave" and "Davey") are *suggested* for
  merging and never merged automatically. A merge moves the history onto one
  record and keeps the other spelling as an alias, so the next sync resolves
  to the right person instead of recreating the duplicate.

### On the device

**Keep the calendar on this device** puts the whole year of rotas on the
phone. It is the smallest thing this app can save — a few kilobytes of text
against a hymnal's forty megabytes — and the only one that keeps itself
current: once saved, opening the calendar with a connection quietly asks the
server for *what has changed since last time* and folds it in. Nobody has to
remember to press update to find out they are on for Sunday.

With no connection at all, it appears on the offline screen beside the saved
books, videos and service orders: pick your name — the same name the app
uses, so choosing it in one place settles it in both — and see what you are on
for, with the day named the way the app names it. Saved while signed out, the
copy holds the dates and no names; and a signed-out sync always fetches a
*full* snapshot, so a copy saved on a shared laptop while somebody was signed
in stops carrying their names the next time it updates.

Two things the payload never says, the device works out for itself, because
getting either wrong means somebody turning up when they shouldn't:

- **A schedule that was turned off takes its dates with it.** Disabling a
  schedule doesn't touch one event row, so those dates are never reported as
  changed or deleted. They would otherwise sit on the phone for good.
- **Days that fall out behind the window are dropped**, for the same reason:
  nothing deletes them, they simply stop being sent.

### Reminders, and what didn't come across

A daily job tells people what they are on for tomorrow, one message however
many rotas they are on — through this app's existing push, email and profile
inbox rather than a second notification stack.

### When somebody can't make it

The rota models an ask and an answer. What it had no word for is the thing that
happens most often *after* a yes: something comes up. Without one, the whole
exchange goes to text message and the rota keeps saying somebody will be there
who won't.

- **"Ask someone to cover this"** puts the slot in front of the rest of that
  team — and nobody else, because a cover request is addressed to the people who
  could do the job. Everyone on the team is told once.
- **Somebody unanswered can ask too.** "I've been asked and I can't — does
  anyone else want it?" is a real thing to say, and making them accept first in
  order to hand it on would be a step that exists only to satisfy a state
  machine. Somebody who has already *declined* can't: there is nothing to cover.
- **The slot changes hands, once.** Two people pressing "I'll take it" in the
  same second is not rare on a Sunday morning, so the write is conditional on
  the slot still being open *and* still being held by the person who asked —
  one winner, and the other is told somebody beat them rather than both being
  thanked.
- **A volunteer who marked themselves away is warned, not refused.** They have
  almost certainly changed their plans, and a rota that argues with the person
  offering to help is a rota nobody helps with. Being already on that service
  *is* a refusal, with the reason said plainly rather than a caught database
  constraint.
- **The rota remembers whose it was.** The organiser's page shows *needs cover*
  against an open request and *covering for X* once somebody has stepped in, so
  a swap reads as a swap rather than as the name quietly changing.
- **The old note doesn't follow the slot.** It was the previous person's aside
  to the organiser, and carrying it onto somebody else's acceptance would put
  words in their mouth.

That has a consequence worth stating plainly: **somebody on a rota with no
account gets no reminder.** The calendar app reached them through anonymous
per-device subscriptions; this app's push is keyed to an account. Linking a
name to a member's account is what turns reminders on for them, and everyone
else still has the calendar, which is the source of truth.

## News

Posts at `/news`: what's happening this week, kept at an address rather than
sent once. Not an announcement banner, which goes when it is dismissed, and not
a broadcast, which exists only in people's inboxes afterwards — a post can be
found again next month, and a link to it in the newsletter keeps working.

- **A date, a byline, a picture.** The date is the moment it was first
  published unless somebody chose another, and **it doesn't move when a typo
  is fixed** — editing a post must not bring it back to the top as though it
  were news again. The byline is free text, because the person typing a post
  up is often not the person it is from.
- **A little formatting, and no HTML.** Headings, bold and italic, links (and
  bare addresses, which link themselves), lists, quotations, pictures on their
  own line, a dividing line. A single line break is kept, unlike Markdown —
  somebody typing an address one line at a time should see it that way. Links
  go to http(s), email, phone or this site; anything a browser would *run* is
  printed as its words with no link. The editor previews with the same
  component the page uses, so there is no second opinion about what it does.
- **Pinned** posts lead the list until somebody unpins them. **Scheduled**
  posts go up by themselves when their time comes. **Members-only** posts are
  absent for visitors — a 404, not a 403, since the title is often the
  sensitive part — and are kept out of the feed, the sitemap and search
  engines.
- **Members can be told** when a post goes up: a push, an email for those who
  asked for them, and a copy in the inbox. Once per post, from the save that
  publishes it, never again — taking a post down and putting it back is
  quiet. A scheduled post goes up quietly too, and the editor says why: the
  scheduled jobs here run once a day, so the notification could arrive hours
  after the post. If the notification can't be sent (the Notifications plugin
  is off, or News itself is), the editor says which.
- **Renaming a post keeps the old address working**, and a renamed
  members-only post's old address doesn't tell a visitor what it is now
  called.
- **An RSS feed** at `/news/feed.xml`, public posts only, carrying each post's
  summary — for feed readers, newsletter tools, and the diocese's aggregator.
- **A homepage row** of the newest three, added at `/admin/home-rows` rather
  than appearing by itself.
- **Starts switched off.** Switched on, News puts a link in everyone's menu; a
  link to an empty page is worse than none. `/admin/news` works either way, so
  the first few posts can be written and scheduled before anyone is shown the
  section.
- Writing news is its own grant, `manage_news`: a post speaks for the church
  in public, and the person trusted with that — often whoever writes the
  newsletter — is a different decision from whoever books the hall. Creates,
  edits and deletes are audited by title; a post's body never goes in the log.

## Events

What's on, at `/events`, and who is coming.

- **A date, a place, a description**, and optionally sign-up. Plenty of events
  are worth publishing with nothing to fill in — a carol service everybody
  simply comes to — so sign-up is a switch rather than an assumption.
- **You don't need an account to sign up.** The people a church most wants at a
  men's breakfast are the ones who have never made one. **Members only** is how
  an event closes that, and such an event is invisible — not refused — to
  anyone not signed in, because a title is a leak too.
- **Places, and what happens when they run out.** A guest counts as a place,
  because a guest sits somewhere. When it is full, sign-up becomes a waiting
  list, or refuses outright if the waiting list is turned off.
- **The last place goes to one person.** Everything that decides "is there
  room" happens under a lock on the event, so four people pressing the button
  in the same second get one yes and three places on the list — not four yeses
  and an overbooked hall.
- **The waiting list moves by itself** when somebody drops out, and again when
  an organiser raises the capacity. It **stops at the first party that doesn't
  fit** rather than skipping ahead to a smaller one: two places free and a
  family of four at the front means nobody moves, because passing over that
  family to seat the couple behind them is exactly what people notice and
  rightly resent. Whoever moves up is told.
- **Members see their own sign-ups** at `/profile/events`, and can cancel from
  there or from the event.
- **Organisers get the list**, on screen and as a CSV for the door, a
  mail-merge or a spreadsheet — with a column saying who is a member, which is
  the one thing the sign-up form didn't ask.

### Paid events

A price per place, for a weekend away, a supper or a concert (the **Paid
events** plugin, off until switched on).

- **Card details never reach the app.** Signing up opens a checkout on the
  payment processor's own page, and its webhook — the same endpoint giving
  uses — says what happened. The checkout carries the sign-up's id and the
  email they typed, and nothing else about them.
- **A place is held while they pay**, counted against the capacity so nobody
  else can take it, for 35 minutes. Paying turns it into a place; not paying
  lets it go, and the waiting list moves into it exactly as it does when
  somebody cancels. The count is right even before anything has tidied the
  lapsed hold away, because a lapsed hold simply doesn't count.
- **The waiting list is held a place too**, for up to two days (never past
  the start), because they didn't choose the moment it appeared. Members get
  a notification; somebody without an account gets an email with a link to
  pay — the waiting-list form tells them it will.
- **The price is frozen when the place is held**, so an organiser changing it
  doesn't change what somebody halfway through paying is asked for.
- **Money is kept as facts, not a status**: what the place costs, and what has
  arrived and gone back. "Paid", "still to pay" and "refund due" are worked out
  from those, so a payment that arrives after the place has gone, or twice
  from two tabs, or for a place the person then cancelled, simply shows as due
  back. The Refund button refunds that and no more — a place somebody still
  has can't be refunded by mistake.
- **A late payment still gets the place if there's room.** They paid for it;
  refusing a free place to make a point would be perverse. If there isn't, it
  is due back.
- **Tickets aren't gifts.** They are kept in their own table — no Gift Aid, no
  statements — and kept when the event or the sign-up is deleted, with the
  event's title copied in. An event people have paid for can't be deleted
  until they're refunded.
- **Switched off, a priced event pauses booking** rather than quietly going
  free. Payments that arrive while it's off are still recorded.
- **The pay link works without an account**, like an unsubscribe link: it can
  pay for the place and do nothing else, is kept out of search engines, and is
  redacted from error reports.

### Something that repeats

A weekly Bible study used to be twelve events typed twelve times. Now it is a
rule, set up at `/admin/events`, kept filled in six months ahead by a daily job.

**A series is not itself an event.** Every date it produces is an ordinary
`Event` row with its own slug, capacity and sign-up list, because "is there a
place for me on the 14th" is a different question from "is there a place on the
21st" and only a real row can answer both. The occurrence's URL says which week
it is for — `/events/prayer-meeting-2026-01-06` — so a link in a newsletter
lands on the right one.

- **The rule is real RRULE** (`FREQ=WEEKLY;BYDAY=TU`), the syntax every calendar
  exports, but nobody types it: the form offers the five repeats a church diary
  actually contains — weekly on chosen days, daily, monthly on the same date,
  monthly on the nth weekday, monthly on the last weekday — and the monthly ones
  read their weekday off the first date rather than asking twice. What it comes
  to is shown back as a sentence ("Every month on the last Saturday") before it
  is saved, because `FREQ=MONTHLY;BYDAY=-1SA` is not something anybody should
  have to read to check they picked the right one.
- **Times are a wall clock and a zone, not instants.** "Tuesdays at 19:30" is
  19:30 in January and in July; a series expanded as instants loses an hour
  every March. The hour that never happens on the morning the clocks go forward
  resolves forward, to when people actually arrive, and the hour that happens
  twice in October resolves to the first of them. See `lib/recurrence.ts`.
- **The sign-up window moves with each date.** Stored as "opens 14 days before,
  closes 2 days before" rather than as two instants — copying one pair onto
  every date would close December's sign-up in September.
- **Removing one date sticks.** The date goes onto the series' exclusion list in
  the same transaction as the event is deleted, so tonight's generator doesn't
  see the gap in the rule and put the cancelled meeting straight back.
- **Editing never rewrites the past.** A title corrected in March renames every
  date still to come and leaves February's alone — that is what happened, and a
  diary that revises it is a worse record than a paper one.
- **Changing the timing leaves booked dates where they are.** Empty future dates
  are cleared out and laid down again from the new rule; a date somebody has
  signed up for stays put, listed under the series, so the organiser can see
  which ones didn't move and ring round. Moving a meeting somebody has booked is
  a conversation, not a database write.
- **Stopping a series never deletes somebody's place.** Future dates with nobody
  down for them are removed; anything past, and anything with a sign-up on it,
  survives as an ordinary one-off event. A sign-up is a promise to a person, and
  unscheduling is not a way to break it.
- **Generating is idempotent**, so the daily job, a missed run and an admin
  pressing save all produce one diary. A unique index on (series, date) is the
  backstop; the generator asking what already exists is what stops it firing.
- **Members see it on the event page**: the series in words, and the next few
  dates as links — somebody who has just missed one wants to know when the next
  is more than anything else on that page.

### In your own calendar (`.ics`)

Everything this app knows the date of can be read by Google Calendar, Outlook,
Apple Calendar and every phone. Three feeds, each with a different answer to
"who is this for":

- **One event** — `Add to my calendar` on its page, at
  `/events/<slug>/event.ics`. A members-only event refuses this outright rather
  than gating it on a session: the URL is opened by a calendar application, and
  there is nobody there to check.
- **What's on** — `/events/calendar.ics`, a public feed to subscribe to once.
  Member-only events are absent for the same reason.
- **Your own diary** — what you're serving at, what you've signed up for, and
  the dates a rota names you on, at
  `/api/calendar/<token>/marine-team.ics`. Made on request from
  `/profile/settings`, and **the token in the URL is the whole of the
  authentication**, because a calendar app cannot log in. So: nobody has one
  until they ask, it can be **replaced** (which stops every calendar following
  the old link) or **stopped**, it is never cached by a shared cache, it carries
  `X-Robots-Tag: noindex`, and it is on the export's forbidden-key list so it
  can never travel in a downloaded file.

Details that decide whether a calendar shows the right thing:

- **A declined rota date is written as `STATUS:CANCELLED`, not left out.**
  Omitting it would leave the entry sitting on the phone of the one person who
  already said no.
- **An all-day event's `DTEND` is the following day**, because DTEND is
  exclusive — writing the same day is what makes all-day events vanish from
  month view in some clients.
- **A repeating event is one entry per date, not one `RRULE`.** That matches how
  it is stored — each date is a real event with its own place count and its own
  page — and a cancelled week is simply absent, with no `EXDATE` list to keep in
  step. `RELATED-TO` groups them.
- **Lines fold at 75 octets without splitting a character.** Octets, not
  characters: cutting between the bytes of an em dash produces a black diamond
  halfway through a word, which a calendar shows rather than rejecting.
- **A sign-up on the waiting list says so** in its title, which is exactly the
  thing somebody forgets between signing up and the day.

Not yet: `CalendarEvent` (the rota side) still carries `recurrenceRule` and
`recurrenceEndDate` columns that nothing reads. The core they need now exists;
wiring it up means deciding how expanded dates travel through the offline
snapshot's delta sync, which is a separate piece of work.

## Forms and connect cards

A form is built at `/admin/forms` and filled in at `/forms/<name>`. The
questions are rows somebody adds, not code somebody deploys — they change every
term, and "add a box for dietary requirements" shouldn't need a release.

- **Ten kinds of question**: short and long answers, email, phone, number,
  date, a drop-down, choose-one, choose-any, and a single tick box.
- **You don't need an account**, which is the whole point of a connect card:
  the person it is for walked in twenty minutes ago. **Members only** closes
  that where it matters, and such a form is invisible rather than refused.
- **Renaming a question doesn't rewrite history.** An answer belongs to the
  question, not to the words it was asked in.
- **Stopping a question keeps its answers.** A question is retired rather than
  deleted, so the responses from March can still say what they were answering,
  and the export keeps that column — after the live ones.
- **The server has the last word on what a valid answer is.** A crafted request
  can't invent a fourth answer to a three-way question.
- **Somebody is told**, at the addresses the form itself names — different forms
  reach different people, and the person who knows which is the one editing it.
- **Responses are marked dealt with, by name.** The way follow-up fails is two
  people each assuming the other rang.

## Reading plans (`/plans`)

A little of the Bible each day, in plans the church writes — through Advent,
alongside a sermon series, or a gospel in a month (the **Reading plans**
plugin, off until switched on).

- **Written as one line a day.** Whoever has "Build reading plans" types the
  days into a text box: passages separated by `;`, a thought or question for
  the day after `|`, and a line with just `-` for a catch-up day. Blank lines
  are ignored, so a plan can be spaced out into weeks. The editor counts as
  you type and names any line it can't take; nothing is saved until every
  line is right, and a plan with no days can't be published.
- **Read at your own pace.** Days can be ticked in any order and unticked.
  The page says "Day 6 of 12 · 2 days to catch up on" — today's reading isn't
  counted as missed until tomorrow, and nothing counts a streak, because
  people miss a Tuesday and catch up on Saturday, and a broken streak is a
  reason to stop. Reading every day finishes the plan, however late.
- **Together or alone.** A plan with a start date gives everybody the same
  day 1, so a church reads together and somebody joining late starts behind
  rather than out of step. Without one, each person picks a start — today,
  or back-dated to begin with everybody else.
- **One nudge a morning**, naming today's reading in each plan somebody is on
  and hasn't yet read: "Today's reading: Isaiah 9:1-7" for one plan, both
  passages for two. Nothing on a catch-up day, after the plan has ended, or
  for somebody who has turned reminders off for that plan. Running the job
  twice never nudges twice.
- **Into the Bible, and into the sermons.** Each passage opens at Bible
  Gateway in the plan's translation (NIV UK unless the plan chooses another).
  A passage in a book the church has preached on has a "sermons" link to
  them; a plan can read alongside a sermon series, and the series page then
  links to the plan.
- **Anybody can read a plan**; following one needs an account, since the
  ticks and the nudge belong to somebody. A member's plans and ticks are in
  their data download, and stopping a plan deletes their ticks.
- **Changing a plan keeps people's place.** Days are kept by number, so
  correcting a passage keeps everybody's ticks; removing days from the end
  drops the ticks on those days. Deleting a plan deletes everybody's
  progress, so the editor says how many are reading it and asks first.

## Sign-up sheets and meal trains (`/signups`)

Who is doing what (the **Sign-up sheets** plugin, off until switched on).
Events ask "are you coming?"; this is the other question a church asks every
week.

- **A sheet is slots with places.** "Bring a dessert (6)", "set up chairs
  4–5pm (2)", "read the lesson (1)". A slot can have a day or not. Members
  put their name down with an optional note — "apple crumble" — that
  everybody on the sheet sees, which is how a harvest supper avoids six
  trifles. Changing the note is putting your name down again, so it works on
  a full slot you already hold.
- **A meal train is a sheet for one family**, after a birth, an illness or a
  death. The editor lays out the meals: a first and last day, which days of
  the week, and what each is called. It can be started from a follow-up about
  a household, where the need usually turns up first, and the sheet links
  back to it.
- **Where to take it goes only to people bringing food.** The delivery
  details and what the family can eat are shown to the family, the office,
  and people with a place on the sheet — and to those only until a week
  after the last day. Everyone else signed in sees the sheet and is told
  that taking a place shows them where to go. The organiser types the
  details in with the family's agreement; the household record's address is
  offered for copying only to whoever keeps the people list, because a family
  agreeing to meals hasn't agreed to have its address handed out.
- **The last place goes to one person.** Taking a place locks the slot's row
  while the places are counted, so six people pressing at once gives one place
  and five "somebody took the last place just before you".
- **People already on a sheet are protected.** A slot can't be made smaller
  than the number holding it, and one somebody holds can't be deleted —
  take their names off first, which tells them, so nobody finds out by
  turning up.
- **Closes by itself.** A sheet closes at the time set, or after its last
  dated slot. After that nobody can sign up or take their name off, and a
  past day can never be un-signed: who brought Tuesday's dinner is worth
  keeping. A closed sheet leaves the members' list except for the people who
  were on it.
- **Reminded the afternoon before.** Everybody with a place on tomorrow is
  told at 16:10, with what they said they'd bring. Each place is marked
  before anything is sent, so running the job twice reminds nobody twice.
- **Members only.** A sheet says who will be where, and a meal train says
  which family is having a hard time, so neither is public. Other members are
  shown by name, never by email address. Publishing can tell every member;
  it's a tick-box, off by default. A member's places are in their data
  download, without anybody else's name or the delivery details.

## Lifts to church (`/lifts`)

Getting people there who can't get themselves there (the **Lifts to church**
plugin, off until switched on). The widow who stopped coming when she gave
up driving, the family without a car on the far side of town.

- **By area.** The office names the parts of town people come from, at
  `/admin/lifts`; a list rather than free text, so "Northside" and "north
  side" are one place. A member offers seats from an area, or asks for a lift
  from one for themselves and whoever travels with them, and sees the
  drivers or riders in the same area. Either side can ask the other.
- **Details only inside an agreed lift.** Before both have said yes, each
  sees a first name and an initial, the area and a note ("I use a walking
  frame", "Sunday mornings only"). Once both have, the driver sees where to
  pick the rider up and each sees how to reach the other — and nobody else
  does: not other drivers, not other riders, not the office, whose view is
  numbers by area and who is driving whom. Stopping a lift hides the details
  again.
- **A child or an adult who needs care rides only with a cleared driver.**
  The person asking says whether anyone travelling is, because nobody else
  knows. Such a request isn't shown to a driver without the clearances the
  church requires — a background check by default, set at `/admin/lifts`
  from the same register as Safeguarding — and neither side can ask or say
  yes across that line. If a driver's clearance lapses or is withdrawn, their
  lifts with a child are paused and the details hidden until it's renewed;
  this is worked out every time the page is read, so there is no nightly job
  to miss.
- **Seats are counted under a lock.** Two riders asking for the last seat at
  once get one yes. A driver can't drop below the seats already agreed, and a
  rider can't add a person their driver has no room for.
- **The one asked answers.** Whoever asked can take it back; only the other
  can say yes or no. Either can stop an agreed lift, and the other is told.
  Notices use the short name, because they land on lock screens.
- **Pausing rather than leaving.** A driver away for a month, or a rider in
  hospital, pauses their offer or request so nobody new sees it. Leaving
  altogether tells whoever they were agreed or pending with.
- **Their own data.** A member's download has their offer or request as they
  typed it and who they were paired with — not the other person's pickup or
  number, which are theirs.

## Courses (`/courses`)

Things that run over a few weeks with the same people (the **Courses**
plugin, off until switched on): Alpha, a membership class, marriage
preparation, a study. Unlike a small group a course ends, and unlike an event
somebody can finish it. Set up at `/admin/courses` by whoever has the new
**Run courses** grant.

- **Sessions in order.** A course is a name, who leads it, where it meets,
  how many places, and a list of sessions with dates. Adding a session starts
  it a week after the one above. A session can meet somewhere else, and can
  carry handouts, readings and links.
- **Open to visitors.** `/courses` lists what's open for sign-up, with places
  left, whether or not somebody is signed in — the people a course like Alpha
  most wants haven't got an account yet. Signing up needs one. A draft is a
  404 to everybody but its leaders.
- **Materials for the people on it.** A session's handouts show to people
  signed up and to leaders, not to the open page, which says they exist.
- **Places counted under a lock.** Two people signing up for the last place
  at once get one yes. A leader can't lower the places below the number
  already signed up; closing sign-up is the way to stop more.
- **The register.** From an hour before each session a leader ticks who came,
  with an "Everybody's here" button. Somebody who left stays on the registers
  for the sessions they were at. A session with a register taken can't be
  removed, only renamed or moved; moving one re-arms its reminder.
- **Finishing is the leader's call.** A course says how many sessions count
  (all of them unless it says fewer), and the People tab marks who is there
  "Ready to finish" and who can't reach it now. A leader marks somebody
  finished — somebody who missed a week and caught up has, somebody who came
  every week and asked not to be counted hasn't. The member is told, and
  their page says so.
- **The roll is never written by a course.** A course can say finishing it
  leads to the roll by profession of faith, baptism, transfer or restoring.
  Then whoever keeps the roll (`manage_people`, with the membership roll
  switched on) picks who to add, dated the day each finished, and each goes
  through the roll's own check: somebody already on it, or not in the people
  list, is named and left off. A leader without that grant sees how many
  are waiting. "Not finished" is refused once it has put somebody on the
  roll — that's corrected on the roll.
- **A reminder the afternoon before.** Everybody on the course is told about
  tomorrow's session, where and when. Safe to run twice.
- **Their own data.** A member's download has the courses they signed up to,
  whether they left or finished, and the register for each session.

## Prayer wall

Ask for prayer at `/prayer`, and pray for what others have asked.

- **Nothing appears until somebody reads it.** Every request waits in a queue.
  This is deliberately not a setting to turn off: an unmoderated prayer wall on
  a church website is a liability with a "post" button.
- **Anonymous means anonymous.** A request can be posted without a name. The
  row still knows whose it is — so the writer can take it down and a moderator
  can act if it is abusive — but no screen anywhere shows it, **including the
  moderator's own queue**, because that screen gets left open on an office
  laptop and a photograph of it is how an anonymous request stops being one.
- **Three audiences**: anyone who visits the site, members, or only the people
  who look after prayer — for the ones that shouldn't be a wall at all.
- **You always see your own**, even while it is waiting. Otherwise writing one
  and hearing nothing looks exactly like it having been thrown away.
- **"I prayed for this" is a number, not a list of names.** The number is an
  encouragement to whoever asked; the names would turn it into a scoreboard. It
  needs an account only so that pressing it twice isn't two.
- **Answered requests stay up**, with a line saying what happened — which is
  the reason to keep a prayer wall rather than a suggestion box.
- The page is never indexed, and the request text never reaches the audit log.

## Small groups

The home groups and studies that meet during the week, at `/groups`.

- **Where it meets is two questions, not one.** A district ("North side, near
  the station") is on the page for anybody. The address is given only to people
  actually in the group. Most of these meet in somebody's living room, and an
  address that has been public once stays somewhere for good.
- **Asking to join is a request the leader answers**, and that is what keeps
  the address safe rather than being politeness: somebody who has only asked is
  not given it, or anyone with an account could learn where a leader lives by
  pressing a button.
- **A leader is not staff.** Whoever hosts the Tuesday group answers the people
  who have asked, on the group's own page — no admin access, no capability to
  be granted, no ticket to whoever runs the website.
- **A full group stays on the list and says so.** The question somebody has is
  "can I come"; "not this one, it's full" answers it, and hiding the group
  doesn't.
- **A group with no leader is flagged**, because it looks perfectly fine on the
  list while having nobody to answer a request.
- Only a yes is a notification: a no is a conversation, and a push saying "you
  were turned down" is the wrong way for anybody to hear it.
- Members see their groups at `/profile/groups`, and can leave or withdraw a
  request at any time.

### Who came

A leader writes the roll up on the night, at `/api/groups/<slug>/meetings`.

- **The roll goes to the people whose job it is to ring round.** A member sees
  their own evenings; other members see nothing, not even a count. That is
  enforced by handing a page a list of at most one row rather than a flag, so
  there is nothing there to total by accident.
- **Apologies is a real answer, not a shade of absent.** It is the distinction
  the whole exercise exists for: a group that can't tell "let us know" from
  "vanished" rings the wrong person.
- **A quietly-missing list** names people nobody has marked present for three
  meetings running who didn't send apologies for the last one — the prompt to
  pick up the phone, which is the only reason to keep a roll at all.
- A cancelled week counts against nobody, at either end. A roll can't be
  written for an evening that hasn't happened.
- Only people currently in the group can be marked, checked against the
  database rather than trusted from the form.

### Discussion guides

The questions a group works through, at `/guides`, written once and used by
every group.

- **Leader notes are absent from what a member is given**, not hidden in the
  markup. The shape handed to a member page has no `leaderNotes` on it at all,
  so a page cannot print an answer it was never given.
- Anybody who leads any group sees them — the person hosting Tuesday doesn't
  need a capability granted to read the notes for Tuesday.

### The group's conversation

A thread on the group's own page, for the six days it isn't meeting.

- **Only people actually in the group read or write it.** Not somebody whose
  request is unanswered, not somebody on the waiting list — as private as the
  address, and for the same reason. Standing is re-read on every request rather
  than carried, so somebody removed on Monday has a tab that stops working on
  Tuesday.
- **A site manager outside the group gets nothing.** The one place this departs
  from the address rule: an address is an operational fact somebody running the
  site may need; a conversation isn't. Putting them in the group works, and
  leaves a row saying so.
- **Taking a message down hides it rather than deleting it**, so the same
  message can't be reposted past the leader who decided about it. Authors
  remove their own. Hidden is dropped in the query *and* in the filter, so a
  message hidden between two polls can't arrive in the second one.
- **Mute keeps somebody in the group and stops the notifications** — the thing
  people actually want when a thread gets busy. The alternative they otherwise
  reach for is leaving.
- Notifications carry the first line only. A group thread is exactly the place
  where the whole of a message shouldn't be sitting on a lock screen.
- Their own messages are in their data export, including ones a leader took
  down, labelled as such.

## Member directory

Who else is here, at `/directory` — behind sign-in and `noindex`.

- **Nobody is in it by default.** A member puts themselves in from **Profile →
  Settings**, one field at a time: an email address or a phone number appears
  only because that person ticked that box. A church directory is the document
  most likely to be forwarded outside the church, so it holds only what people
  chose to put in it.
- **A listing goes when the person does.** Leaving or being unauthorized takes
  them out without anybody remembering to tidy up, because the listing is a
  view of live rows rather than a copy.

## Households

People belong to families, at `/admin/households`.

- **One address, one family.** A church that only knows individuals asks four
  people for the same address and posts four letters through one door. A
  household groups members with a role — adult, child, other — and is what an
  address, a collection permission and a giving statement hang off.
- **The address goes to the household's own people**, and to whoever keeps the
  membership. Not to anybody else, and not to a site manager who happens to
  have an admin login.
- **Ages without birth dates.** How old somebody is gets answered without the
  date ever being handed out, so a page cannot print one it was not given.
  Birthdays and anniversaries coming up are built from the same function.
- **Suggested names.** A new member with a surname and an address already in
  the book is offered the household rather than starting a second one.

## Children's check-in

Signing a child in, and only letting the right person take them home, at
`/admin/checkin`.

- **Two things, not one.** The code presented has to match *and* the person
  collecting has to be an adult of that child's household. Either alone is how
  the wrong person walks out with a child: a code gets photographed, and a
  household contains people who should not be collecting.
- **The code can't be raced for.** It is derived from the session and the
  household rather than allocated, so two desks signing families in at the same
  moment cannot hand out one code twice or collide over it.
- **An override exists and has to say why.** Sometimes the grandmother really is
  at the door and the code is at home. The reason is written down and kept —
  an override nobody has to explain is one that becomes the normal route.
- **Lookalike characters are left out** of codes, the same way the television
  pairing codes leave them out: nobody reads an O on a wristband at a noisy
  door.
- **Medical notes are written at registration and appear nowhere else** — not on
  the desk list, not in a search result.

### Calling a parent

A room leader asking a child's grown-ups to come (the **Calling a parent**
plugin, off until switched on; needs check-in). The clipboard of mobile
numbers and the volunteer sent to find somebody in the back row, replaced.

- **From the register.** Each child in the room has "Call a parent", then a
  reason: please come, upset, needs changing, unwell, hurt. "Please come"
  gives none, which is sometimes kinder.
- **To the people the desk would release to.** The active adults of the
  child's household, read at the moment of calling — never whoever happened
  to bring them in, and never anybody who has since left the household. Only
  they can open the call or answer it.
- **Now, and by text where agreed.** A notification goes to every device
  they have at once, whatever their digest setting, and a text goes to
  anyone who gave a number and agreed to texts. Both say the room, the
  child's first name — siblings in different rooms share a code — why, and
  the code from their ticket.
- **The desk is told who was reached.** "Sent to Ruth Bell by text. Edith
  Bell and Peter Bell have no way to be reached." A text the gateway refused
  is said to have failed. When nobody could be reached the desk is told so
  in amber, with a link to the code screen.
- **"On my way."** The notification opens a page with the room, the reason,
  the code and one button. The first grown-up to press it is shown on the
  register; a second is told who already did.
- **The code screen** (`/checkin/screen`), for the projector: each open
  call's code and room, big enough for the back row, and never a child's
  name. For whoever works the desk or runs the service.
- **Not twice for one press.** Pressing again within two minutes is refused
  with how long to wait; after that it re-sends the same call. Two leaders
  pressing together send once.
- **Closes itself.** A call ends when the desk marks it sorted, the child is
  collected, or the room closes — the last two read from the register
  rather than remembered. Each call, each re-send and each answer is in the
  audit log.

### Self check-in at the door

Families check their own children in on a tablet by the door, and a label
printer beside it prints the labels (the **Self check-in at the door**
plugin, off until switched on; needs check-in). The queue at the desk on a
Sunday morning, taken away.

- **The tablet isn't anybody's account.** Whoever works the desk adds it at
  `/admin/checkin/kiosks` and gets a setup code, good once for fifteen
  minutes. Typed on the tablet at `/kiosk`, it gives the tablet a secret of
  its own — in a cookie the page can't read, sent only to the tablet's own
  API — that opens self check-in and nothing else. Nobody signs in on it, so
  a tablet left unattended opens nothing but this; one that goes missing is
  signed out from admin and stops working at once.
- **A QR code or a phone number.** A parent shows their family code — in the
  app under their profile, at `/checkin/family`, or on a card the desk
  prints for families without the app — to the tablet's front camera or a
  handheld scanner. Or they type the number they gave the church; it's
  compared by its last nine digits, so `07700 900123` and `+44 7700 900123`
  are the same number. A parent can replace their family's code, and the
  old one stops working.
- **Only on check-in days, and not too fast.** A lookup shows a family's
  children's first names, so the tablet answers only while a room is open
  today, and thirty lookups a minute per tablet at most.
- **Who's coming in.** The family sees their children by first name and taps
  who's here. Each child is offered only the rooms open today that their age
  fits; where one fits it's chosen, where several do the family picks, and a
  child no room takes is sent to the desk with the reason. A child already in
  says where.
- **The desk's own rules.** Each child goes through the same check-in as at
  the desk — a room that's closed, the wrong age or somebody already signed
  in is refused the same way — and is recorded as brought in by whoever's
  number it was, checked in by the tablet. One child refused doesn't stop the
  others going in.
- **What the tablet is told, it can only use on that family.** A lookup
  hands back a signed ticket for that family on that tablet, good for ten
  minutes; checking in takes the ticket, so the page can't add a child from
  another family.
- **The labels.** A name label for each child — first name, room, code and
  date — and a collection slip for each room with the same code, because
  codes are per family per room. It's the code on the register, on the desk's
  release screen and, with Calling a parent on, on the screen in church; the
  slip says so.
- **A flag, never the note.** A child with a medical note gets "✚ Medical
  note: see the register" on their label, so the room leader knows to look;
  what the note says stays on the register.
- **A jammed printer.** A child's label can be printed again from the tablet.
  A collection slip can't: anybody who knows a family's number could print
  one. A lost slip is for the desk.
- **The printer.** Labels are laid out at the stock's own size — Dymo,
  Brother and 4 × 2 inch stocks are listed — with each label a page. In
  Chrome started with `--kiosk --kiosk-printing`, they print with no dialog.
  "Test print here" prints a sample at a tablet's stock from the admin page.
- **Nothing left on screen.** The tablet goes back to the start after a
  minute untouched, and twenty seconds after a family is done, so the next
  family never sees the last one's children.

## Giving

Recording what came in, at `/admin/giving`.

- **No card details are stored, because none ever arrive.** Payment happens on
  the processor's own hosted page; what comes back is an amount, a currency, a
  fund and an opaque reference. The parser keeps five fields and drops the rest,
  and a test asserts no card detail survives it. A parser that keeps whatever it
  is given is how a last-four ends up in a church database with nobody having
  decided to put it there.
- **Money is whole pence, everywhere.** A total that has been through a binary
  fraction disagrees with the bank by a penny in December and nobody can say
  which penny.
- **A delivery can't be replayed.** It is signed with a timestamp, which stops
  it being replayed tomorrow, and recorded against a unique reference, which
  stops it being replayed now.
- **Statements say what they left out.** Gifts to a fund that isn't claimable
  are excluded from the total *and* reported as a figure, because somebody
  comparing this to their bank statement needs the difference to be explicable.
- **A refund is kept, not deleted**, and counted in no total: the accounts have
  to show that money arrived and went back. It is matched by the payment's own
  reference, which is what the processor's refund names.
- The tax year start is configurable and defaults to 6 April. With no webhook
  secret set the endpoint answers 503 rather than trusting whatever posts to it.

## Follow-ups

Turning what the app knows into something a person does, at
`/admin/follow-ups`.

- **The missing half.** The app already knew who had gone quiet and already
  collected connect cards. Neither turned into "Ruth, ring this person, by
  Friday", so both stayed reports. A nightly sweep raises the jobs.
- **Unclaimed is a state worth seeing**, and the list puts it first. A queue
  where everything is the pastor's by default is a queue nobody else opens.
- **Dismissed is not deleted, and does not come back.** "We looked and decided
  against" is a different fact from "nobody got to it", and a card that
  reappears the night after somebody dismissed it is how a church learns to
  ignore the whole screen.
- **Closing one means writing what came of it.** A job marked done with nothing
  written taught nobody anything.
- The office sees the queue. Everybody else sees only what is theirs — a
  follow-up names somebody and often says why they are being rung.

## Sermon drafts (`/admin/sermon-drafts`)

A summary for the sermon's page, chapters for the video, and questions for
small groups, drafted from the transcript with Claude for somebody to check
(the **Sermon drafts** plugin, off until switched on, and `ANTHROPIC_API_KEY`).
Whoever holds "Manage videos" site-wide drafts and applies; turning the
questions into a guide also needs "Manage events, forms and groups", since
guides belong to the small groups.

- **Nothing reaches members until a person applies it.** A draft waits on its
  own page. The reviewer edits the summary, renames and retimes chapters,
  rewords or unticks questions, then applies what they want: the summary
  becomes the video's description, the chapters replace the ones it has, the
  questions become a discussion guide linked to the video — made
  **unpublished**, so it goes through the same hands as any other guide.
  Each part is optional; all of them happen or none do.
- **The transcript decides, not the model.** Each chapter is placed by the
  words it opens with, and those words are looked for in the transcript; a
  quote a question hangs on is looked for too (only punctuation, capitals and
  the shape of apostrophes are forgiven, and an ellipsis counts as not said).
  What isn't found is shown as not found and starts unticked. A quote that
  isn't in the transcript never goes into a guide — the server checks again
  when applying, whatever the page sent.
- **Times are estimates.** A transcript has no timestamps, so a chapter's time
  is how far through the transcript its words fall, applied to the running
  time, rounded down to five seconds. The page says so; the reviewer sets
  the real time.
- **Drafted in the background.** Asking answers straight away and the draft
  is written after the response — usually a minute or two. A draft whose run
  died (the function timed out, the server restarted) is picked up by the
  nightly job, up to three tries; after that it says it gave up, and can be
  asked for again.
- **A failure says why.** Declined by the model, cut off, not in the expected
  shape, the key refused: each is a failed draft with a reason, never an
  empty one that looks like a sermon with nothing to say. A sermon a model
  declines to work on — they speak about abuse, suicide and war — is re-run
  on another model inside the same request first.
- **One draft per video.** Drafting again replaces it; throwing it away keeps
  whatever was applied from it. The page says which model wrote it, and
  warns when the transcript has been corrected since, so the quotes were
  checked against the old words.
- **What is sent**: the sermon's title, the preacher's name, its readings and
  its transcript. Nothing about anybody in the congregation.

## Next steps for newcomers (`/admin/next-steps`)

The path a church walks newcomers along — come to a newcomers' lunch, have
coffee with a pastor, join a small group, start serving, become a member —
and where each newcomer is on it (the **Next steps for newcomers** plugin,
off until switched on). Kept by whoever has "Manage households", since
newcomers are people on the same list, most of them with no account yet.

- **One path, in order, written by the church.** Each step has a name, a
  line for the newcomer about what it is, and how it's ticked: by hand, or
  by the app when somebody makes an account, signs up for a chosen event (or
  any event), joins a small group, goes on a rota, or comes onto the
  membership roll.
- **Most steps tick themselves.** Every night, and whenever the page is
  opened, the app ticks what the records show. A step reached stays
  reached: somebody who joined a group and left it did join a group, and
  cancelling a lunch booking doesn't untick the lunch. Only a person can take
  a tick away.
- **Any order.** People join a group before the lunch all the time. Where
  somebody *is* is the first step not yet done; everything they've done
  after it stays ticked. Somebody put on the path who has already done
  things gets those ticked straight away.
- **A stall becomes a follow-up.** A step can say how many days somebody may
  sit on it. Counted from the last step they did — not from when they
  started, so three steps in a month and a pause at the fourth isn't months
  of being stuck. The follow-up goes to whoever is walking with them, one per
  person per step, and it closes itself, saying why, once they do the step,
  finish, stop, or come off the path: a card about a problem that has solved
  itself teaches people to stop reading cards. Needs the Follow-ups plugin;
  without it the stall still shows on the page.
- **Stopping is kept.** Moved away, settled at another church: somebody can
  be stopped with a reason, and brought back. They stay in the figures,
  because a funnel that forgets the people who drifted away flatters the
  path. Taking somebody off the path altogether deletes their ticks but never
  the person.
- **How far people get.** A bar for each step: how many of the people who
  started in the last three, six or twelve months (or ever) reached it, with
  how many finished and how many stopped.
- **The newcomer's own page.** Somebody on the path with an account sees it
  at `/next-steps` — what they've done, and what the next step means — and
  their profile points there until they've finished. Nobody else has the
  page. Their place on the path is in their data download.

## Rooms and resources

What is booked and when, at `/admin/resources`.

- **The hall stops being double-booked.** Events had a free-text location and
  nothing stopped two of them claiming it, which is discovered on the Saturday
  by two groups standing in the same doorway.
- **Back-to-back is allowed.** 11:00–12:00 and 12:00–13:00 do not clash; that is
  how a hall is actually used, and a checker that calls it a conflict gets
  switched off within a week.
- **Two people saving at once get one booking and one honest refusal**, because
  the check and the write happen together under the room's own lock.
- **Capacity warns rather than refuses.** A fire-safety figure somebody typed
  once and a guess at numbers are not grounds to turn a booking away — refusing
  on two soft numbers is how people stop recording either.
- A refusal names what it clashed with and when, because "the hall is booked" is
  not a useful message.

## Youth trips and weekends away (`/trips`)

Residentials, days out and summer camps, from the sign-up form to the coach
home (the **Youth trips and weekends away** plugin, off until switched on).
Whoever organises them holds *Run youth trips*; the leaders going on a trip
don't need it.

- **Signing up** is for a parent or carer with an account, because consent
  needs somebody to give it. They pick a child from their household — name,
  birthday and any medical note come with them — or type one in; give
  medical conditions, medication, allergies, dietary needs and the doctor,
  up to two people to ring, their own number for the trip, and whether
  photos may be used. They tick that they agree to the trip's consent text
  and type their name. The text is copied onto the sign-up as it stood, so
  changing it later doesn't change what anybody agreed to.
- **Ages** are taken on the first day of the trip, which is what a venue's
  rules mean; a child outside the range is told their age on that day.
- **Places** go first come, first served, under a lock, so the last place
  goes to one child. After that, sign-ups go on a waiting list. When a
  parent withdraws a child, the organisers are told who's next; giving the
  place is their decision, and the parent can be told.
- **Payment in instalments.** The organiser splits the price into up to
  twelve payments with dates, adding up to the price exactly; with no plan,
  it's due on signing up. Each parent sees what's paid, what's due now and
  what's next. Money is applied to the earliest payments first, so paying
  ahead clears the next one. A **funded place** at a lower price pays the
  same plan scaled down, the last payment taking the pennies. The page says
  plainly that nobody misses out for money.
- **Paying online**, where payments are set up, opens a card checkout for
  any amount up to what's owed; the payment is recorded from the processor's
  webhook, once, and never as a gift. Cash, cheques and transfers are
  recorded by the organiser. Refunds — at the processor or by hand — are
  kept with their date. See Receipts and payments.
- **Leaders and ratios.** Leaders are added by email. One counts only if
  their safeguarding records hold on the trip's **last day** — a check that
  runs out on the Wednesday of a week away doesn't cover the week — against
  the kinds the trip requires (a criminal-records check by default). The
  trip says how many children it has, how many cleared leaders that needs
  (one per the chosen ratio, never fewer than two), and how many it's
  short. A leader who isn't counted is told why, in the trip's words.
- **Only cleared leaders see the children.** The register and the emergency
  sheet are open to the organisers and to leaders whose records cover the
  trip; a leader whose check has lapsed sees the trip but not the children.
- **The register works with no signal.** A leader can keep it on their
  phone; it then opens from the offline screen too. They tick each child
  present, say where ("Leaving", "The services", "Lights out"), and save;
  the count says who's missing. Counts wait on the phone until there's
  signal, and each carries an id made on the phone, so one sent twice is
  kept once. Each count keeps who was missing at the time.
- **The emergency sheet** prints each child with their allergies, medical
  details and who to ring, with the leaders' numbers and the venue — the
  paper copy for when every phone is flat. It says to shred it afterwards.
- **The details are deleted after the trip.** A fortnight after the last day
  by default (set per trip), a nightly job clears every child's medical,
  dietary and contact details, whatever the retention settings say. Who went,
  their consent and the money stay. A copy kept on a leader's phone removes
  itself the same day.
- **Retention**: the sign-ups themselves can be given a period, counted
  from the trip's last day. Payments stay: they're in the accounts.
- **Their own data**: a parent's export includes their sign-ups, with the
  consent they gave and what they paid.

## Hiring out the hall (`/hire`)

Letting rooms to outside groups — the yoga class, the Brownies, a child's
birthday party — from the first enquiry to the deposit coming back (the
**Hiring out the hall** plugin, off until switched on; rooms come from Rooms
and resources). Whoever takes the bookings holds *Hire out rooms*.

- **The public page** lists the rooms offered, with the usual hourly rate,
  the rate for charities and community groups, the deposit and a line about
  each. A week at a time, it shows when each room is free and when it's taken,
  08:00 to 23:00 in the visitor's own time — never whose booking it is, or
  what for. The times are written out too, for a screen reader.
- **Asking**: the room, who it's for and what, a date and times, optionally
  every week for up to 52 weeks, roughly how many, and whether they're a
  charity or community group. They tick that they've read the hire agreement,
  which is on the page, and the time they did is kept. They're emailed to say
  it arrived and that it isn't a booking yet. Three an hour from one address,
  thirty across the site, and a hidden field for scripts.
- **An enquiry doesn't hold the room.** Anybody can send one, and a form that
  held the hall would be a way to block it. Weekly dates keep their wall-clock
  time across the clocks changing, in the zone they were asked from.
- **Confirming holds every date, or none.** Each date is booked through Rooms
  and resources; if any clashes — choir practice on the third Tuesday — none
  is held, and the refusal names the clashing dates and what's in the way.
  Take those dates off, or move them, and confirm again. A date added to a
  confirmed hire is held at once, on the same terms.
- **The price** is the rate times the hours, rounded to the penny once. The
  rate is suggested from the room's prices — the community rate for a group
  that said it's one, or that's saved as one — and set by whoever takes the
  bookings.
- **The invoice** is numbered in order (HIRE-0001, …) under a lock, with its
  amount fixed from the dates and rate at that moment; after it, neither can
  change. It can be emailed with the church's payment details, and prints.
  Marked paid with a date and how, it's in Receipts and payments (see there);
  marked unpaid again, to put a mistake right, it comes out, and both are
  audited.
- **The deposit** is taken, then returned or kept, with a reason for keeping
  it. Each step can be stepped back. Only a kept deposit is income.
- **Declining or cancelling** lets go of the room for every date still to
  come, and can email them, with the reason. Either can be opened again —
  except an invoiced hire, which starts afresh.
- **Regular hirers**: a hire can be saved as a regular hirer, or linked to
  one, so the contact, the community rate and their history are in one place.
- **Keys**: each key to the building, and who has it — a hirer or a named
  person — since when. A key still with a hirer a fortnight after their last
  booking, with nothing more booked, is flagged at the top of the hire list.
- **The agreement** is written once under Rooms and prices, shown on the
  public page, and printed for each hire with its details and the dates,
  with lines for both sides to sign.
- **Retention**: hire that came to nothing — declined or cancelled, with no
  invoice and no deposit held or kept — can be given a retention period.
  Anything with money on it stays.

## Attendance

How many people were here, at `/admin/attendance`.

- **The denominator everything else needed.** The app could say which sermon was
  watched most and which hymn this congregation looks up. It could not say how
  many people were in the building on Sunday — so giving, check-in, group rolls
  and follow-ups were each a figure with no population to divide by.
- **A count taken by a person, never inferred.** Nothing derives it from
  check-ins or sign-ins. Counting digital traces systematically undercounts
  exactly the people a church most needs to notice: the elderly, visitors,
  anybody without an account. This takes the number a steward writes on the back
  of a service sheet.
- **Missing is missing.** A week nobody counted is kept as unknown, never as
  nought, and it stays unknown all the way through — out of the averages rather
  than divided by, and drawn as a gap rather than a zero bar. A nought is a claim
  that nobody came, and a chart that cannot tell the two apart eventually
  frightens a leadership team with a graph of its own missing paperwork. A
  genuine nought — a service called off for snow — is still a count, and is kept
  as one.
- **Visitors are counted within the total, never added to it.** A visitor is an
  adult or a child who was there. The form says "of whom visiting", and a count
  with more visitors than people is queried at the point of entry, because it
  almost always means somebody read it as "plus".
- **Trends over spans, not Sundays.** Weather, half-term and one large funeral
  each move a single week enough to mean nothing. Eight weeks are compared with
  the eight before, "level" is a band rather than a point, and on thin data it
  says it does not know instead of answering badly.
- **Odd counts are queried, never refused.** Easter really is three times a
  normal Sunday, and a checker that refuses the true number is one somebody works
  around by not recording Easter.
- **It names nobody.** Practical as well as principled: this is the figure that
  goes to deacons' meetings and denominational returns, and a number carrying no
  personal data can be sent anywhere without anybody thinking about it first.
- One count per gathering per day, so a second steward writing up the same
  service corrects the first rather than adding a congregation to the chart.
  Reading the chart needs `view_analytics`; writing a count needs
  `manage_events` — the person who knows which services actually ran.

## Church life (`/admin/dashboard`)

The numbers about people, rather than the ones about content.

- **Separate from `/admin/analytics` on purpose.** That page is views,
  watch-through and hymn look-ups. This one is attendance, children signed in,
  small-group membership, giving and the follow-up queue. The two answer
  questions different enough that one page holding both would be read as
  neither.
- **You see only what you already have.** Giving appears for `manage_giving`,
  the follow-up queue for `manage_people`, groups and check-in for
  `manage_events`. A section somebody may not see is **absent from the payload**
  rather than sent empty — a key that is merely null still tells you the money
  exists and how curious to be about it.
- **Giving per head divides by a real count**, or says it cannot. No assumed
  congregation size, ever.
- **Every tile opens the thing it counts.** A number nobody can check is a number
  that gets quoted wrongly in a meeting.
- It says how many weeks have no count, because every figure that divides by a
  congregation is only as good as those.

## The membership roll (`/admin/membership`)

A church keeps a roll because somebody asks it to: a denominational return, a
charity annual report, a vote that needs a quorum. What they ask is not "who is
a member?" but "who was on the roll on 31 December?", and those are different
questions. A boolean on a person answers only the first, and answers it for
today — the moment somebody is removed, last year's roll becomes unknowable,
which is exactly when the auditor asks for it. So the roll is **derived** from
an append-only log of changes and never stored.

- **Every change carries the date it took effect**, not the date it was typed. A
  revision held in March records lapses dated to the previous 31 December, and a
  transfer letter that arrives in June records the date on the letter.
  Recording-time dates would put people in the wrong year's figures, which is
  the whole thing this is for.
- **A person's changes must alternate**: joining, leaving, joining. Two
  joinings with no leaving between them is the state that makes a roll count
  somebody twice, and it cannot be prevented by a column because it depends on
  the dates of every other change that person has. The check runs against the
  person's record as at the *new entry's own date*, because backfilling is
  normal — and against the entries that follow it too, since a joining slipped
  into the middle of an open spell breaks the sequence just as surely as
  appending one does.
- **Nothing is ever edited or deleted.** A correction is a further entry. An
  editable log would not keep last year's roll reproducible, which is the only
  reason the log exists.
- **One enum, not a kind and a reason**, because the direction *is* the reason:
  a baptism is a joining and a death is a leaving. Two columns would invite the
  pair that cannot happen. The eight routes — baptism, profession of faith,
  transfer in, restored, death, transfer out, at their own request, lapsed at a
  revision — are what a return asks to be counted separately.
- **Being restored is its own route**, not another transfer in, because a
  return asks about it separately and because "a member since 1998" is wrong
  for somebody who left in 2003 and came back in 2022. The roll dates each
  person from the start of their *current* spell.
- **Why somebody came off the roll is read one person at a time**, never in a
  listing, and recorded in the read log when it is. A transfer is nothing; a
  removal is not, and a roll is a thing churches pin to a noticeboard. Same
  shape as the safeguarding register withholding a withdrawal reason, for the
  same reason.
- **A revision gives the four figures a return wants**: so many at the start,
  so many in by each route, so many out by each, so many at the end — with the
  counts worked out independently of the movements and a loud warning when they
  disagree. Routes nobody came or went by are left out, because eight zeroes
  would bury the two numbers that matter.
- **The opening roll is the day before the span starts.** A joining on the
  first day belongs to the span's movements, not to what was already there;
  counting it twice is the boundary error this sort of report always has, and
  every total still looks plausible when it happens.
- Soft-deleted people drop out of the listing and their history still stands: a
  person removed from the app is not a statement about whether they were a
  member in 2019, so historic figures stay intact while the name stops
  appearing.
- The picker offers people already on the roll as well as those who are not —
  somebody has to be on it to come off it, and a picker that hid them would
  make a death impossible to record.

## Members' meetings (`/meetings`)

The annual meeting, a vote on a building project, electing deacons (the
**Members' meetings** plugin, off until switched on). Run at
`/admin/meetings` by whoever has "Run members' meetings" — usually the church
secretary.

- **Who votes is the roll on the roll date.** The membership roll as it stood
  on the day the secretary chooses, worked out from the roll's own history,
  so somebody who joined the night before or left last month is where the
  constitution puts them. The date is fixed when the notice goes, so the
  quorum can't move under the meeting.
- **The notice goes to everybody on that roll** with an account here, with
  the agenda and the papers (the accounts, a report — links to the file
  library or anywhere else). The secretary is shown who has no account, so
  theirs can go by post. The page warns when there are fewer days left than
  the constitution asks for; it doesn't refuse, because that's the church's
  call. A meeting is invisible to members until its notice has gone, and
  only ever visible to people on its roll.
- **Apologies and proxies beforehand.** A member can send apologies, which
  the minutes record by name, or ask another member to vote for them. The
  constitution's rules are set per meeting: how many proxies one person may
  hold (nought for none), and whether they count towards the quorum. Nobody
  holds their own, somebody who has given theirs away can't hold one, and
  somebody holding one can't give theirs away, so a vote can't travel a chain
  nobody can follow. The secretary can record a proxy form handed in on paper
  under the same rules. All of it closes when the meeting starts.
- **The register and the quorum.** The secretary marks people present or
  with apologies; voting online marks somebody present by itself. The
  quorum is a share of the roll, a fixed number, or the larger of the two.
  A proxy counts only when its holder is there and the member isn't — a
  proxy in the pocket of somebody who stayed at home represents nobody.
- **Votes open when the meeting has started**, and only when it is quorate
  unless the chair says otherwise — which the audit log records. A motion is
  for-or-against (more for than against, or two thirds of those voting for or
  against; abstentions are counted and reported but decide nothing, and a tie
  fails), or an election for a number of places. A tie across the last place
  elects none of those tied and names them, so the meeting decides rather
  than the alphabet.
- **A secret ballot.** Members vote on their phones, and a proxy holder has a
  ballot for each member they hold one for. What is kept is that somebody's
  vote is cast — so it can't be cast twice, even by five presses at once —
  and a running count for each answer, written together. There is no record
  anywhere of which answer was whose. Nobody, the secretary included, sees an
  online count until the vote closes, because a count watched while one
  person votes is that person's vote. A member's data download says which
  motions they voted on, never how.
- **Hands in the room too.** When the chair closes a vote, the secretary
  adds the hands counted in the room — from people who didn't vote on a
  phone — and the result is worked out once and kept, so nothing changed
  afterwards rewrites it. Members see the results as each vote closes.
- **Minutes.** "Draft from the meeting" writes a starting point: how many
  were there, apologies by name, whether it was quorate, and each result as
  counted. The secretary corrects it and publishes it to the members on the
  roll. A meeting that has taken a vote can't be deleted.

## Safeguarding

Who has been checked, at `/admin/safeguarding`.

- **The guard that was missing.** The app signs children into a room and
  controls who may collect them, and schedules volunteers onto teams. Neither
  knew whether the adult doing either had been checked. A church keeping its
  children's register on a computer and its safeguarding status in a folder has
  the two halves in the wrong places: the computer can say exactly which adult
  was at the door and not whether they were cleared to be there.
- **It records the fact, never the certificate.** That somebody saw the
  document, on what date, and what it clears the volunteer to do until. There is
  no field for a disclosure number, an offence or a scan — a criminal-records
  certificate has its own retention rules, and the reference box says it is for
  the church's own filing, because a box labelled only "reference" is a box
  somebody types a disclosure number into.
- **It refuses rather than warns.** A team can be set to require a clearance,
  and then an uncleared person cannot be put on it — not on the roster, not on a
  service, and not by taking somebody else's cover. A warning on a rota screen
  is a thing somebody clicks past at half past eight on a Sunday morning.
- **The desk closes without anybody revoking a login.** The check-in desk can be
  set to require a clearance, and it is checked on every request: a clearance
  withdrawn on the Saturday closes the desk on the Sunday.
- **Withdrawn is not expired.** One is a date nobody got to, the other is a
  decision somebody made, and a system that collapses them tells a later enquiry
  the wrong story. The row is kept and flagged rather than deleted, so somebody
  stood down never later reads as though they had simply never been checked.
- **The reason for a withdrawal is asked for, never displayed.** It is not in the
  register, not in the refusal message a rota keeper sees, and not in the audit
  line. It is fetched for one record, by whoever asks for that record, and the
  asking is logged.
- **Expiries become jobs.** What is running out goes into the follow-up queue
  with somebody's name and a date on it, far enough ahead that a check can
  actually come back in the time. Only for people on a team that requires it —
  chasing somebody for a check nothing asks of them is how a church teaches its
  volunteers to ignore these.
- Kept by whoever keeps the household records, and by nobody else. Whoever
  schedules a service is told yes or no; they are not shown the register behind
  it.

## Pastoral care (`/care`)

The care list: who is in hospital, housebound, in a care home or bereaved,
who visits them and when (the **Pastoral care list** plugin, off until
switched on). In most churches it lives in the minister's head and a few
volunteers' diaries, and the person who hasn't been visited in six weeks is
the one nobody noticed.

- **Two grants, because the two jobs need different things.** *Visit for the
  care team* shows the list and lets somebody record visits. *Lead pastoral
  care* puts people on the list, sets who visits, and reads and writes the
  private notes. Nobody else sees the list or the menu link, and anybody else
  asking for it gets a 404. Admins are on the care team like anybody granted
  it, but the lead grant has to be given to them like anybody else — an admin
  doesn't read the minister's notes by being the person who set up the site.
- **What the care team sees**: the person, their situation (in hospital,
  housebound, in a care home, bereaved, unwell at home), where to visit —
  a ward and visiting hours as well as the household's address — what the
  lead wants visitors to know, and the visits so far with each visitor's note
  for the next one.
- **What only the leads see**: why. The notes are added to, never changed,
  and say who wrote each. A visitor recording a visit can add one — anything
  the minister should know — and the leads are told; the visitor can't read
  it back, or anybody else's.
- **A rota, in turns.** The lead ticks who visits, in order; the list shows
  whose turn it is next, round and round, starting after whoever visited
  last. The minister calling in counts as a visit without taking anybody's
  turn. When a visit comes due, whoever's turn it is is told that morning —
  or the leads, if nobody is on the rota. Visits are weekly, fortnightly,
  four-weekly or eight-weekly; the list is ordered by the next one due, with
  overdue ones marked.
- **Home communion**, fortnightly or four-weekly, for those who receive it at
  home: when it was last brought and when it's next due, on the list and in
  the reminder. A visitor ticks "Brought communion" when they record a visit.
- **After a death.** For somebody bereaved, the lead gives the date of the
  death, and the leads and the rota are reminded a month, six months and a
  year on — the last of those long after most visiting has stopped, so it
  comes even once they're off the list. A reminder missed by a night catches
  up within the week; a date typed in months late doesn't fire the ones
  already past.
- **Nothing that means much on a lock screen.** Reminders name the person and
  say a visit is due, or that it's six months since the bereavement. None
  says why, or where.
- **Taking somebody off the list** stops visits and reminders; a note of why
  goes in the pastoral notes. They can be put back. A closed record stays
  until the retention rule for pastoral care, if one is chosen, takes it with
  its visits and notes — and never before a bereavement's year is up.
- **The audit log** records that a case was opened, changed or closed, by
  whom — but not whose it was, since the audit log is read by people who
  aren't on the care team.
- **Their own data.** A member's download says when they were on the care
  list and lists the visits they made — not what anybody wrote, which is
  asked for from the minister.

## Baptisms, weddings and funerals (`/occasions`)

From the first enquiry to the entry in the church's register (the **Baptisms,
weddings and funerals** plugin, off until switched on). Most of the people
asking have never been to church and have no account, and a funeral is
usually asked for by the funeral director, so the form at `/occasions` is open
to anybody.

- **Asking.** Somebody picks a baptism, a wedding or a funeral, says who it's
  for, any dates in mind and anything else, and leaves a name, an email and
  optionally a phone number. They're thanked, and emailed to say it arrived.
  Whoever arranges them — holders of *Arrange baptisms, weddings and
  funerals*, and admins — is told at once. Three enquiries an hour from one
  address, and thirty across the site, is the limit; a hidden field catches
  form-filling scripts without a puzzle for people.
- **Following it.** Somebody signed in sees what they've asked for on the same
  page — by their account, or the address they gave — with where it's got to,
  the date, place and minister once it's booked, the preparation sessions and
  the fees. Never the arranger's notes.
- **Booking** (`/admin/occasions/<id>`): the date and time, how long, the
  minister — chosen from anybody with a staff grant — and where. If Rooms and
  resources is on, a room can be held through it, so the church isn't promised
  twice: choir practice in the way is a refusal that names it, and the old
  booking stays as it was. A minister already down for another service at an
  overlapping time is refused, by name. Then **Book it** — which needs a date,
  a time and a minister — with an email to say so, and a notification too if
  they have an account.
- **Where it's got to**: enquiry, booked, done, declined or withdrawn. A
  service can't be marked done before its day; declining or a withdrawal lets
  go of any room held and keeps a reason; either can be opened again. New
  enquiries are at the top of the list, then what's coming up; what's over is
  folded away, with a flag on any service done and not yet in the register.
- **Preparation**: sessions with a date and time — the baptism visit, the
  marriage course, meeting the family — ticked off as they happen.
- **Fees**: organist, bells, verger, whatever the church charges. Added
  unpaid; marked paid with a date, how, and which fund it went into. A paid
  fee is in Receipts and payments (see there) and can't be deleted; it can be
  marked unpaid to put a mistake right, which the audit log records.
- **The registers.** Once a service is done, it's entered in the register of
  baptisms, of weddings or of funerals, with its own details: date of birth,
  parents, godparents and address for a baptism; the couple and witnesses for
  a wedding; date of death, age, burial or cremation and resting place for a
  funeral. Entries are numbered in order under a lock, so two made together
  never share a number, and a church moving from paper carries on its book's
  numbering — upwards only. Old entries can be copied in from the paper book.
  **An entry is never changed**: a correction is a note in the margin, with
  who wrote it and when, as in a paper register. Each register prints, and
  downloads as a spreadsheet (with anything that looks like a formula
  defused).
- **Certificates.** Every entry prints a certificate with the church's name,
  the entry number, and lines to sign and date. A wedding's says plainly that
  it's the church's record of the service, not a legal certificate of
  marriage — that comes from the civil registration.
- **Kept for good.** The registers are the church's permanent record, so the
  retention screen lists them as not covered. A member's data download has
  the enquiries they made; the registers and the arranger's notes aren't
  theirs to take.

## Raising a concern (`/concern`)

A way for anybody to tell the safeguarding lead about a worry (the **Raising a
concern** plugin, off until switched on). In most churches this is a paper
form in a drawer, and the volunteer who heard something at the crèche door on
Sunday doesn't know where the drawer is.

- **Only named leads read a concern.** Whoever manages people names the
  safeguarding leads and deputies at `/admin/concerns`, by the email they sign
  in with. Being an admin isn't enough, and no permission grants it: admins
  can't read concerns, and nothing on that page reads one. Every change to the
  list is told to everybody who was a lead before or is one after, with who
  made it, and goes in the audit log — so nobody can quietly add themselves.
- **The form.** Who they're worried about (a child, an adult, not sure, and a
  name if they know it); whether somebody may be in danger now, which tells
  them to call the emergency services first; whether somebody who works or
  volunteers with the church may have caused harm; what they saw or heard, in
  the words used, with a line asking them not to investigate or promise
  secrecy; when, where, who else knows, and how to reach them.
- **The reporter can leave a lead off.** Every lead is ticked; if the worry is
  about one of them, the reporter unticks them, and that lead can never be
  shared in. An optional contact outside the church — the denomination's
  safeguarding adviser, say — is shown on the form for the times the right
  person isn't one of the church's own. With no leads named, the form isn't
  shown; the outside contact is.
- **Leads are told at once, and nothing leaks.** The notification goes to
  every device whatever their digest setting, and says only "A safeguarding
  concern has been raised" — nothing that means anything on a lock screen. A
  concern nobody has opened after twelve hours is chased twice a day.
- **A record that is added to, never changed.** `/safeguarding` lists what a
  lead can read, unread first. Each concern shows what was written, exactly as
  written, then its record: notes, actions, who was spoken to, referrals
  (with who it went to) and decisions, each with who and when. To correct an
  entry, add another. Status changes and sharing are recorded the same way.
- **Who opened it.** Every opening is recorded on the concern, for the other
  leads to see — and kept there rather than in the audit log, because the
  audit log is read by admins, and "somebody opened SC-2027-004" is already
  more than they should know.
- **The reporter hears that it was read, and no more.** `/concern` lists what
  they've raised, with "Sent. It hasn't been opened yet." or "A safeguarding
  lead has read this.", what they wrote, and a box to add to it. The leads are
  told when they do. Nothing of the leads' record is shown to them.
- **When the leads change.** A concern stays with the leads it went to. If
  none of them is a lead any more, it passes to whoever is, so a record never
  becomes unreadable because people moved on. A lead can share a concern with
  another lead, never one the reporter left off.
- **Nothing is deleted on its own.** Closing a concern needs a date it comes
  up for review, suggested from who it's about: 25 years for a child, 6 for an
  adult, at least 10 for an allegation against a worker — a starting point,
  with a note to follow the denomination's guidance. On that date it's marked
  for review, and a lead keeps it longer or deletes it with its record; the
  deletion, as the reference and nothing more, is the one thing about a
  concern that goes in the audit log.
- **Their own data.** A member's download lists the references and dates of
  concerns they raised; a copy of the record is asked for from a lead, who can
  weigh what in it belongs to other people.

## Text replies

Somewhere for an answer to land, at `/admin/sms`.

- **A shared inbox.** A reply to "can you do Sunday?" used to reach a phone in
  somebody's pocket and stop there.
- **A thread is a phone number, not an account.** Most of the people a church
  texts have no account, and a reply from a number nobody recognises is still a
  reply somebody has to read — putting it in a "couldn't match" pile is how it
  is never read. Where the number *is* recognised, the name is shown.
- **STOP is acted on where it arrives**, not left in a list for a volunteer to
  notice, and honoured on the way out too: a reply to somebody who opted out is
  refused. START turns it back on.
- **A gateway that retries files one message**, not two.
- Twilio's own signature scheme and a shared-secret one for a self-hosted
  gateway are both checked. With neither configured the endpoint answers 503 and
  stores nothing — an inbox anybody can post into is worse than no inbox.

## A leader writing to their group

From the group's own page, alongside its conversation.

- **The thread reaches whoever opens it; this reaches everybody**, in their
  inbox. That is what a leader wants for "we're not meeting this week", and the
  standing reason a WhatsApp group survives alongside all of this.
- **A leader can only write to the group they lead.** The audience comes from
  the page's own lookup, not from the request, so changing an id addresses
  nobody.
- **Email only.** A text costs money per recipient, and that decision belongs
  with whoever keeps the membership rather than with every leader of every
  group.
- **The same consent rules as an announcement.** Somebody who turned
  announcement emails off has turned them off here.
- A few sends a day, not fifty.

## Announcements

One message to everybody, or to one group, from `/admin/broadcasts`.

- **Choose an audience**: everyone, a permission group, a small group, a
  service team, or everyone signed up to an event — most of whom have no
  account, and are reachable at the address they typed.
- **Email, text, push**, any combination.
- **It tells you who it will reach before you send it**, and why the rest it
  won't: "reaches 312 people — and 41 get nothing · 28 no mobile number, 13
  turned off announcement emails". Without that number, "I told everyone" is
  false and the people who got it assume everybody did.
- **Consent is three separate rules.** Email is on unless somebody turned
  announcements off — a different switch from "email me when a sermon
  publishes", because turning that off is not asking to miss a cancellation.
  A text needs an explicit yes and a number the member typed in themselves;
  a number given on a public event form is never treated as consent. Push
  needs a device already signed up.
- **Send yourself a test first.** The one thing that makes a typo in a message
  to four hundred people survivable is having read it on a phone.
- **It survives being interrupted.** The list is frozen before anything goes
  out and each person is marked as they are sent, so closing the laptop
  half-way means the rest go later — not that everybody gets it twice.
- **One bad address doesn't stop the rest**, and the failures are listed
  afterwards with the reason the provider gave.
- Texting works through Twilio or your own gateway; with neither set up, the
  channel says exactly which settings are missing. The cost in message
  segments is shown as you type — a single curly apostrophe pasted from a word
  processor halves what fits in one text, which is worth knowing before it is
  multiplied by three hundred.

## The weekly email

"This week at …", emailed by itself on the day the church chooses, to the
people who never open the app — in most congregations, most of them.

- **What's in it**: news from the last seven days, events in the next seven,
  new sermons, and — at the top of each person's own copy — what they are
  down to do: their service rota (with "please say whether you can" when they
  haven't) and their name on any schedule. An optional line at the top from
  whoever looks after it.
- **A week with nothing in it sends nothing.** An email that is sometimes
  empty teaches people to stop opening it. In a week with no church news,
  only the people on a rota hear — for them there's still something to say.
- **Who gets it**: members who haven't turned it off, and haven't turned off
  church email altogether. Every copy has a one-click way out that works
  without signing in — and urgent announcements stay on, since stopping a
  newsletter isn't asking to miss "no service tomorrow".
- **Read it before anybody else does**: the admin screen shows this week's
  exactly as it would arrive, with the reader's own rota, and sends a test to
  the person looking.
- **Sent once a week, whatever happens.** It goes early in the morning; a
  send interrupted part way is finished overnight; running the job twice
  never sends twice. Each copy is marked as it goes, and a refused address
  is listed with the provider's reason.
- **Starts switched off.** Set it up, read the preview, then switch it on.

## Importing from a spreadsheet (`/admin/import`)

People and households, gifts, and the membership roll, from a CSV — because
Gift Aid, statements and the roll are only worth anything with history, and
nobody will retype years of it.

- **See what every row will do first.** Choosing a file shows each row as
  new, already here, or a problem with the reason and its line — problems
  first — and which column fed which field. A file with any problem imports
  nothing: fix those rows and choose it again.
- **It only adds.** Somebody already on file is left exactly as they are; a
  gift with a reference already imported is skipped; a membership change
  already on the roll is skipped.
- **Nothing ambiguous is guessed.** Dates are day first (03/04/2025 is 3
  April); month-first, two-digit years and impossible dates are refused.
  Amounts in pounds and pence; a decimal comma is refused. "Joined" or "left"
  without saying how is refused, because the roll records a baptism and a
  transfer differently. A fund or giver not on file is a problem, not
  something invented — import people first, then gifts and the roll.
- **Reads what other systems write**: "Surname", "Forename", "DOB", "Donor",
  "Transaction ID", "Standing order"; comma, semicolon or tab separated;
  quoted cells with commas and line breaks in them. A template for each kind
  is offered.
- **Every import can be undone** — exactly what it added — until any of it
  has been used: a person since given a gift, checked in or put on a rota, a
  household somebody has since joined, a gift already in a Gift Aid claim.
- People and the roll behind `manage_people`; gifts behind `manage_giving`.
  Imports and undos are in the audit log.

## Data retention (`/admin/retention`)

How long each kind of personal record is kept — because data protection law
expects personal data not to be kept longer than it's needed, and until now
the app kept everything for ever.

- **Thirteen kinds**: prayer requests, form responses, event sign-ups, small
  group messages, live chat, text messages, who announcements went to,
  members' inboxes, dealt-with Tell us reports, finished follow-ups, people
  taken off the pastoral care list, hall hire enquiries that came to nothing,
  and youth trip sign-ups. (A trip's medical details don't wait for this:
  they go a fortnight or so after each trip, whatever is set here.) Each says in a sentence exactly
  what it deletes and from when it counts.
- **Nothing goes until somebody decides.** Every kind starts at "keep". While
  it is, the screen says what the suggested period would delete, so the
  decision is made knowing its size; once a period is chosen it says what
  goes tonight and over the next thirty days.
- **Only what is finished.** An open follow-up, an unanswered report, a
  sign-up for an event still to come, an announcement still sending: those
  are in use, however old. Deleting a sign-up keeps the event; deleting who an
  announcement went to keeps the announcement.
- **Some things are not on the list, on purpose**, and the screen says why:
  gifts and Gift Aid, children's check-in records, safeguarding clearances,
  the membership roll, the registers of baptisms, weddings and funerals,
  people and households, and the audit log.
- Deleted overnight, or by **Delete now** on one kind at a time after being
  told how many. Every deletion is recorded — kind, cutoff, how many, and who
  — and is in the audit log. Admins only: when the church deletes people's
  data is a trustees' decision.

## Tell us

A way for anybody to say that something is broken, or that they wish the app
did something, at `/feedback` — and to hear what became of it.

- **When a page breaks, it says so in the app's own words** rather than Next's
  generic message: what happened, *Try again*, and a way home. There was no
  error page at all before this, so a crash was a dead end and the only record
  of it was a server log nobody was reading.
- **That screen offers a report, and never sends one by itself.** It carries
  what the person can't describe: the error's id (the same id is on the line
  in the server's logs), the page, the browser in words — "Safari on iPhone" —
  whether they were in the installed app, whether they were offline, and
  which build the page came from. When that build is older than the one
  running, the report says so: a phone that kept a tab open across an update
  is the usual answer to "it's fixed, but they still see it".
- **What is never sent.** Page content — the page might be a prayer request or
  a safeguarding record — and the secret part of an address: a share link is
  `/s/<token>` and a calendar feed carries a token too, so those are replaced
  before anything is kept, on the server, whatever the browser sent. A test
  walks every route in the app and fails if a new one with a token isn't
  covered. An idea carries only its words.
- **Two kinds, and no voting.** "Something's not working" and "I wish it
  could…". Reports that say the same thing are merged under the first, which
  counts *how many people* said it; votes would measure who uses the app most,
  not what matters.
- **Everybody who said it hears what happened.** Marking a report fixed, done
  or turned down — with a line of reply, or without — tells its sender and
  everyone merged into it, once, through the usual notifications and their
  inbox. Their `/feedback` page lists what they've told us and where each
  stands; a merged report shows its original's progress rather than
  "duplicate", which would read as being brushed off. Visitors can report too,
  and are told that signing in is how they'd hear back.
- **The queue** is at `/admin/feedback`, behind `manage_plugins`: whoever
  decides what the site does is who hears what's wrong with it. Unread first
  and oldest first, then the acknowledged ones most-asked first. A private
  note per report; deleting is for spam, and sends anything merged into it
  back to the queue. Whoever looks after the queue is notified when a report
  lands in an *empty* one — one notification per pile, not twenty for twenty
  people hitting the same crash — and the notification never says what the
  report says.
- **Ten reports a minute site-wide, five in ten minutes from one member.**
  Members' own reports and replies are in *Download my data*; the private note
  isn't, and nothing anybody wrote goes in the audit log.
- **On from the start**, unlike News: it shows nobody an empty page. "Tell us"
  is in the footer, in Settings, and in the menu — which in the installed app,
  where there is no footer, is the only way to it short of a page breaking.
  From the footer or the menu it carries the page it was opened on.

## Languages

The app's own screens come in English and Spanish, and a church can add a third
by adding one file.

- **It follows the browser first.** Somebody whose phone is in Spanish gets
  Spanish without finding a setting — `Accept-Language` is honoured with its
  quality weights, and `es-ES` or `es-419` both mean Spanish. A language the
  app doesn't speak falls back to English rather than half-translating.
- **A choice sticks**, on that device, next to the theme.
- **What is translated**: the navigation, and the events, forms, prayer and
  small-group pages — the ones a visitor who doesn't read English most needs.
  The library, the reader and the admin screens are English only for now.
  Adding to a language is filling in one file; a key missing from it won't
  build, and a translation that has quietly dropped a number from a sentence
  fails a test.
- **What language a sermon is in is a different question**, and has its own
  setting on a video and on a series. An episode with no answer takes its
  series'; a series with no answer is the site's default. Deliberately not
  "any language": filing every untagged sermon under every language would make
  the filter useless in the church that most needs it, where most of the
  archive predates anybody thinking about this.

## Importing from YouTube and Vimeo

A church that streams its service to YouTube every Sunday already has the
sermon there. `/admin/video-feeds` points at a channel, playlist, Vimeo account
or showcase and brings them in nightly.

- **An imported video is an ordinary video.** It goes in a series, gets a
  speaker and scripture references, appears in search, can be favourited and
  put in a playlist — it simply plays in the source's own frame, with a
  "Watch on YouTube" link for anyone who would rather.
- **Editing an import sticks.** Rename "Sunday Service 12/10/25 || FULL
  SERVICE" to "The Cost of Discipleship" and no later sync will undo it. Each
  field is compared against what the source said last time, so untouched fields
  keep updating and edited ones are left alone — one field at a time, so
  renaming the title doesn't stop the description importing.
- **New imports arrive unpublished** unless the feed says otherwise, because a
  church that streams its whole service doesn't want the twenty minutes of an
  empty stage appearing on its own site.
- **What an imported video cannot do**, and says so rather than failing:
  downloads (there is no file of ours), captions (they are the source's),
  automatic transcription (it needs a file), and thumbnail upload. The download
  button doesn't appear at all.
- **A feed that hasn't changed costs one request**, and removing a feed keeps
  the videos it brought in.
- Needs `YOUTUBE_API_KEY` or `VIMEO_ACCESS_TOKEN`; without one the screen says
  which is missing rather than importing nothing every night in silence.

## Live chat

A chat beside a live stream, switched on per stream at `/admin/live`.

- **Off unless somebody turns it on.** A members' prayer meeting and a carol
  service streamed to the wider world are not the same decision.
- **Open only while somebody is watching** — half an hour before the start
  until an hour after the end. Early enough for people arriving to say hello,
  long enough that the conversation a service starts isn't cut off
  mid-sentence, and then closed. The messages stay readable; the box goes.
- **Slow mode**, in seconds, raised by a moderator when a stream gets busy. It
  counts from *that person's* last message, not the chat's — limiting the whole
  chat would let one fast typist silence everybody else.
- **Anyone can take down their own message; a moderator can take down
  anybody's**, and mute somebody for that stream, which also hides everything
  they have already written. A muted person is muted for the evening, not for
  ever — a site-wide ban is a different decision, made calmly on a different
  screen.
- A removed message never reappears, even in a browser tab that was a few
  seconds behind.
- The page asks for new messages every few seconds and **stops entirely while
  the tab is hidden** — a church leaves this open on a laptop all week.

## On the television

Three separate things, and it is worth being plain about which is which.

### Sign in with a code on the screen

You cannot type an email address and a password with a remote control. A
television shows six characters; somebody opens `/link` on their phone, types
them, and is asked — by name — whether to sign *that* television in. The
television, which has been asking all along, gets a token a few seconds later.

The code on the screen is not the thing that signs anything in. It is visible
to everybody in the room, so it only ever names a request; a separate secret
that never leaves the television is what redeems it. The characters avoid every
pair that looks alike on a screen, and typing the one you thought you saw still
works.

Members see their signed-in televisions at `/profile/devices` and can sign one
out at any time — worth doing for a set they no longer have, since the sign-in
does not expire on its own.

### A catalogue feed

`/api/tv/feed.json` is the shape Roku's **Direct Publisher** reads: point a
channel at it and Roku builds and ships a real television channel, with no
BrightScript and nothing to maintain. `/api/tv/feed.xml` is the same catalogue
as MRSS, which most other platforms and search integrations take.

**Only public content goes in a feed.** A feed is fetched by somebody else's
server with no session, cached by them, and republished to every television
that installs the channel. There is no login to put in front of it, so anything
members-only is excluded — including a public video inside a members-only
series.

### A screen for a remote

`/tv` is the app at arm's length: large type, margins that survive a
television's overscan, and focus that moves with the four arrows. Nothing
wraps at the end of a row and moving between rows keeps your column, because
with no pointer, focus reappearing somewhere unexpected leaves you lost. It
works today in the browsers built into Samsung and LG sets, and on anything
with an HDMI stick.

### What is not here

**A native Roku, Apple TV or Android TV app.** Each is a separate codebase in a
different language, a developer account, a store review and hardware to test
on — none of which lives in this repository, and none of which can honestly be
built from it. What is here is everything such an app would need from this
side: the sign-in, the catalogue, and a screen that already works.

## Present mode

A hymn's words on the screen at the front of the room. **Present** sits on a
hymn's page; **Present this service** sits on a service plan and starts at its
first hymn with words, carrying on through the order — whoever is driving
never goes back to a list between hymns.

- **One verse at a time**, as large as it will go, white on black with a light
  option for a bright room. Verses come from the shape the lyrics were typed
  in: a blank line separates them, and a block that names itself ("Chorus",
  "Refrain:") is that rather than a numbered verse, so the numbering skips it
  the way the printed book does.
- **Driven from anywhere.** A presenter's clicker is a keyboard, so
  PageDown/PageUp turn a verse, as do the arrows and the space bar; tapping
  the right of the screen moves on, the left goes back. The chrome fades after
  three seconds and returns on the first touch, key or nudge of the mouse.
- **It stays awake and stays put** — the same screen lock as the reader, and
  full screen is one button (or `F`).
- Text size and palette are remembered **per device**, because the projector
  in the hall and the phone in your hand want different answers.

Only words can be presented — a scanned page is a photograph, not text. They
can be the lyrics on a hymn's own row, or words typed against a number inside
a whole-book hymnal (see **Words for a hymn inside a book** above), so a plan
built from book numbers is projectable once somebody has typed those hymns
out. A hymn with nothing saved says so rather than showing an empty screen.

## The bottom bar

In the installed app the row of icons along the bottom is the only navigation
there is, so what belongs in it depends on why someone opened the app. **This
device → Bottom bar** in `/profile/settings` adds, removes and reorders the
destinations it holds: Home, Search, New, any section of the library (a
Hymnals category included), your own lists, Profile, and Admin for staff.

- **Five across, then it scrolls.** Five is what fits on a phone before the
  labels stop being readable, so up to five share the width the way a tab bar
  normally does. Add more — up to ten — and the icons keep a thumb-sized
  width of their own and the row scrolls sideways instead of squeezing, with
  the section you are in scrolled into view. The picker marks the ones that
  sit past the fold.

- Stored **per device**, with the theme and playback preferences — the same
  member can have the hymnal on their phone and the default set on the church
  computer — and applied the moment it changes, with no reload.
- A device that has never touched it keeps exactly the bar it had.
- A choice is stored as destinations, not positions, and re-resolved against
  what that viewer may currently see: a category that gets unpublished, or a
  page whose plugin is switched off, drops out of the bar rather than sitting
  there leading nowhere. If nothing survives, the app's own suggestion is
  drawn, because an installed app with an empty bar has no way to get
  anywhere.
- The bar is snapshotted for the offline screen each time it renders, which
  is what lets those icons still be there with no connection.

Limits worth knowing: the Wi-Fi-only preference relies on the Network
Information API, which only Chromium implements — where the connection type
can't be read, downloads go ahead rather than being blocked everywhere. The
storage cap is advisory (the browser's own quota is the real limit) and never
interrupts a download in progress. And downloads are MP4 files in a normal
browser cache: this is offline convenience, not DRM.

## Book reader

PDF and EPUB files open in an in-app reader at `/read/[fileId]` instead of
only being downloadable. A **Read** button appears next to Download on any
file the reader can open, wherever files are listed (a series or a category).
Gated by the **Book reader** plugin, which a category can turn off for its
own section like any other.

- **Reading** — PDFs render page by page with zoom and a page jump box;
  EPUBs reflow as a scrolling document, which reads better on a phone.
- **Swipe to turn the page** — in a PDF, a swipe left or right turns the
  page, and the arrow keys do the same on a desktop. Scrolling still
  scrolls: the gesture decides which way it is going before it claims the
  touch, a second finger is a pinch-zoom, and once you have zoomed in past
  the width of the screen a sideways drag pans the page instead. Turn it off
  from the reader's toolbar or under **Reading** in `/profile/settings` —
  per device, like the other settings there.
- **Contents** — the PDF outline or the EPUB navigation document, nested,
  each entry jumping straight to its place. A contents entry whose
  destination doesn't resolve is shown greyed rather than dropped, so a
  half-broken outline doesn't look like an empty one.
- **Go to hymn 214** — a **Hymn** box in the reader's contents bar takes the
  number on the board and opens that hymn, which in most books is not the
  page it is printed on. The same box sits on a book's contents page (it
  opens the reader there) and on the offline screen. The number is read from
  the front of each contents entry — "214", "1. Holy, Holy, Holy", "Hymn 45",
  "No. 12", "#7" — never from inside a title, since following a number that
  happens to end a title would look like it worked and be wrong. Books whose
  contents aren't numbered don't show the box.
- **Back and Next, by hymn rather than by page** — a bar along the bottom of
  the reader names the entry being read and steps to the one either side of
  it, using the book's own contents. **Back** goes to the start of the hymn
  being read before it goes to the hymn before it, which is what you want
  after paging past the first verse. A book with only one contents entry, or
  none that resolve, shows no bar.
  - In a **hymn-per-file** book — one whose hymns are separate files rather
    than one PDF — the same arrows sit at the foot of each hymn's page,
    stepping in the order that book's list shows and skipping any hymn the
    viewer can't open.
- **Search in the book** — matches across every page (PDF) or spine section
  (EPUB), listed with a snippet of surrounding text. Where an admin has read
  the book's pages (see **Reading a scanned book's text** above), the search
  answers from that instead: one request rather than six hundred pages parsed
  in the browser, and it finds words on a scan, which searching the open
  document never could. Results read by OCR say so.
- **Page offset** — a scanned book whose printed page 1 sits behind a title
  page and ten pages of contents would otherwise be listed by its PDF page
  numbers, which match nothing in the paper copy. Setting **Page offset** on
  the file (Details, in the admin file list) to the number of front-matter
  pages makes the contents list, the page box and the search results quote
  the printed numbers instead. Everything stored — a member's place, a mark,
  a `?page=` link — stays in PDF pages, so an offset can be corrected later
  without moving anyone's place; front matter itself shows no number, and
  the reader displays the PDF page alongside while an offset is set.
- **When a browser can't draw the pages** — pdf.js needs a fairly current
  browser engine, and an older phone can open a PDF perfectly well without
  being able to run the library that draws one. The reader says so plainly
  and offers the book in the browser's own PDF viewer, at the page you were
  on, rather than showing an error. The offline screen behaves the same way.
- **Reading text size** — A− and A+ beside a hymn's words and in the EPUB
  reader's bar, remembered per device. The moment anybody discovers a hymn is
  too small to read is while they are looking at it, in a pew, which is not
  when somebody goes hunting through a settings page — though it is under
  **Reading** in `/profile/settings` as well. An EPUB is scaled as a
  percentage so the book's own headings and verses stay in proportion rather
  than all collapsing to one size. A scanned PDF is left out: its pages are
  pictures, and the reader has zoomed them from the start. Present mode keeps
  its own separate size, because a projector across a hall and a phone in a
  hand are never the same answer.
  - **It works offline too.** The offline screen reads the same setting and
    can change it, since a hall with no signal is exactly where the size
    matters and there is no settings page to reach.
- **The screen stays on** while a book or a hymn is open, so a phone doesn't
  dim halfway through the second verse. It's released as soon as you leave the
  page or switch away from the app — nothing here keeps a screen on in the
  background — and it can be turned off under **Reading** in
  `/profile/settings`. Some browsers don't offer this at all, and there the
  screen behaves as it always has.
- **Read aloud** — speaks the current page or section with a voice and speed
  picker, advancing through the book on its own. **It stops when the app is
  minimised**: browsers suspend speech for a backgrounded page, and no
  setting here can override that. A scanned PDF with no text layer has
  nothing to read and will simply do nothing.
- **Marks** — highlight selected text, bookmark a spot, and attach a note to
  either, all listed in a sidebar that jumps back to where each was made.
  Marks are per member and private to them.
- **Your place is kept** — reopening a book returns to where you stopped,
  stored per account (not per device), so it follows you between phone and
  desktop. Signed-out readers can still open a public book; nothing is saved.
- **Opening a book a second time is cheap** — a hymnal is tens of megabytes
  that never change, and it used to arrive again in full every time somebody
  looked up a hymn. Now the browser keeps its copy and only asks whether it
  is still current, which comes back as a few hundred bytes; the book itself
  is read off the device. Access is still checked on every open, so this
  costs nothing in control: a member who loses access is refused on their
  next open exactly as before. Its contents list — the hymn numbers and
  titles, which are read out of the PDF's bookmarks and are the slow part of
  a book's page — is remembered on the device too, for a month, and re-read
  from scratch whenever the file is replaced.

### How file access actually works

Every file the app links — the reader, the Download button, audio players,
podcast enclosures — is served by `/api/files/[id]/content`, which checks
access on **every request** against the live session. Nothing links Bunny's
CDN directly any more.

That matters because a CDN URL is permanent and unauthenticated. It can't be
revoked, it works for anyone who has ever been sent it, and it can't express
a rule this app relies on: whether a file is public depends on its series'
`memberOnly` flag, which an admin can change at any time. Serving through the
app means flipping that flag takes effect on the next request rather than
never.

Two things still need doing in the Bunny dashboard, because code can't do
them:

1. **Turn on Token Authentication** for the storage pull zone (Pull Zone ->
   Security) and put the key in `BUNNY_STORAGE_TOKEN_AUTH_KEY`. Until then
   the pull zone still answers anyone who knows a file's URL — the app has
   stopped handing those URLs out, but ones already shared keep working.
2. **Optionally, set up the public podcast zone** (all four
   `BUNNY_PUBLIC_STORAGE_*` / `BUNNY_STORAGE_PUBLIC_PULL_ZONE_HOSTNAME`
   vars). This is a **separate storage zone**, not an edge rule on the
   private one: a private file simply isn't in it, so there's no path to
   guess and no rule that can be quietly deleted later. Never point it at
   the same storage zone. Left unset — the default — podcast audio streams
   through the app route instead, which is safer but uses your app's
   bandwidth rather than Bunny's edge.

### Publishing a podcast episode

Publishing to the podcast feed is **per file and opt-in**: a "Not in
podcast" / "In podcast" button on audio files in `/admin/files`. Ticking it
copies that file into the public zone; the feed lists an episode only once
that copy has actually landed, so it can never advertise a URL that 404s.
The button reads "Podcast pending" when the intent is set but the file isn't
mirrored — either the copy hasn't finished, or something currently
disqualifies it.

A file leaves the public zone automatically when it stops qualifying:
marked members-only, unpublished, hidden, scheduled out, expired, trashed,
or moved into a series that is itself members-only, unpublished, hidden or
trashed. Flipping the cause back restores it without re-ticking anything,
because the admin's intent is stored separately from the mirror's state.

Two things to be clear about:

- **Publishing a podcast episode isn't reversible the way the rest of this
  app's access control is.** Un-publishing removes it from the feed and
  deletes the public copy, which stops *new* downloads — but listeners'
  apps have already fetched the file, and nothing can recall that. This is
  inherent to podcasting, which is exactly why it's opt-in per file.
- Existing audio was **not** back-filled when this was introduced. Before,
  every audio file in a public series was implicitly a public episode with
  nobody opting in; those feeds will be empty until someone ticks the
  episodes they actually want published.

Limits worth knowing: a **highlight of selected text only works in a PDF**.
An EPUB's pages live in an iframe the reader library owns, and the selection
inside it isn't readable from the surrounding page — so marking in an EPUB
saves a bookmark at the current position rather than pretending to capture
text it can't see.

Reading still needs a connection. The caching above makes a re-open cheap,
not free: the browser has to ask whether its copy is current before it may
use it, which is what keeps access checks immediate — so with no signal at
all a book won't open. That is a different thing from a downloaded video,
which plays with the network off. A very large PDF (over 48 MB) also keeps
streaming in pieces as it always did, since waiting for the whole file
before the first page appears would be the worse trade.

Stepping by contents entry is as good as the book's own contents. A PDF
whose bookmarks were never added has nothing to step through, and an EPUB
that packs several hymns into one section file steps by section rather than
by hymn — there is no ordering for anchors inside a document to do better
with.

## Auth

Access is decided from **two** independent checks — by default both must
pass, but `AUTHORIZATION_MODE` can relax that to either one alone:

```
authenticated with Auth0
  ↓  member of an approved Auth0 organization   (org_id claim, ID token)
  ↓  email ACTIVE in AuthorizedEmail            (PostgreSQL, via Prisma)
  ↓  application access
```

| Org member | Authorized email | Result under `BOTH` | Result under `EITHER` |
| --- | --- | --- | --- |
| no | no | DENY | DENY |
| no | yes | DENY | ALLOW |
| yes | no | DENY | ALLOW |
| yes | yes | ALLOW | ALLOW |

**How the two checks combine** is set by the `AUTHORIZATION_MODE` environment
variable:

| `AUTHORIZATION_MODE` | Org member | Authorized email | Who gets in |
| --- | --- | --- | --- |
| `BOTH` (default) | required | required | both, as above |
| `ORGANIZATION` | required | ignored | any approved organization member |
| `ALLOWLIST` | ignored | required | anyone on the list |
| `EITHER` | sufficient alone | sufficient alone | either one, as above |

Unset or unrecognised resolves to `BOTH` — a typo must never be the thing that
opens a door, and there is no value that switches both checks off. In
`ALLOWLIST` or `EITHER` mode the app also stops sending `organization` on the
login request: in `ALLOWLIST` mode Auth0 would otherwise reject non-members
before the app's own check ran, making the mode a no-op; in `EITHER` mode it
would be worse, since it would block the personal-account path entirely
before that person ever got a chance to be let in on their allowlist entry
instead. Both results are recorded on every refusal regardless of mode, so an
administrator can see what would happen under a stricter setting. A relaxed or
reshaped mode is stated in a banner on `/admin/authorized-emails` rather than
left to whoever remembers the variable.

`EITHER` is the "personal account or organization account" mode: someone who
is a member of an approved organization signs in on that alone, and someone
who isn't — a personal Google account, say — still gets in with an ACTIVE
allowlist entry, with neither required of the other. It needs one additional
Auth0 dashboard setting beyond what the other modes need: this Application's
**"Type of Users"** set to **"Both"**, under Application → **Login
Experience** — without it, Auth0 itself still insists on an organization even
when the app stops asking for one, and the personal-account path never
becomes reachable.

**Inviting a single guest without relaxing the mode for everyone** — an
`AuthorizedEmail` row can be individually flagged **`organizationExempt`**
("Guest" in `/admin/authorized-emails`, toggled with the "Make guest" /
"Require organization" button). An ACTIVE, exempt row is checked before
`AUTHORIZATION_MODE`'s own rule and always lets that one address in,
organization or not. This is the narrower fix for "I want `BOTH` for
everyone, but need to let in one guest speaker who isn't in our
organization" — `EITHER` mode answers a different question ("should anyone
on the allowlist skip the organization check"); the exempt flag answers
"should *this specific person*." A suspended exempt row is still refused —
the flag waives the organization check, not the allowlist's own ACTIVE
status.

A guest has to sign in through **`/auth/guest`** rather than the normal Log
in button, and this is not optional: when an organization is required and
configured, `/auth/login` names it on the authorization request, so Auth0
turns a non-member away at the identity provider — before the callback, and
so before the allowlist (and their exempt row) is ever consulted. The guest
route starts the identical login with the `organization` parameter omitted,
which is the only way their request survives long enough to be judged on the
exempt row. It grants nothing on its own: `authorizeIdentity` still decides,
and an address without an ACTIVE exempt row is refused exactly as before. It
404s when no organization is required, since the normal login already omits
the parameter in that case. Like `EITHER` mode, it needs the Auth0
Application's "Type of Users" set to "Both" (Login Experience tab).

The route also has its own master switch, **closed by default**: the "Guest
sign-in link" toggle at the top of `/admin/authorized-emails`, backed by a
one-row `AuthSettings` singleton (`isGuestLoginEnabled()` /
`setGuestLoginEnabled()`) rather than an env var, so opening it for an
invited guest and closing it again once they're done needs no redeploy —
just a click. Closed, `/auth/guest` 404s identically to the "no organization
required" case, so the response itself never reveals that a guest path
exists; `/access-denied` only offers the link once it's actually open, so a
guest who tried the normal button and lands there isn't pointed at a dead
link.

- **Organization** — `AUTH0_ORGANIZATION_ID` is a comma-separated list of
  accepted organization ids, so a deployment isn't limited to one. With
  exactly one configured (and `BOTH`/`ORGANIZATION`/`EITHER` mode), the app
  sends it as `organization` on the authorization request, so Auth0 refuses
  non-members at the identity provider (a personal Google account never
  reaches the callback with a usable token). With two or more configured, that
  parameter is left out instead, which is what makes Auth0 show its own
  organization picker rather than assuming one (needs "Prompt for
  Organization" turned on for this Application in the Auth0 dashboard).
  Either way, `isOrganizationMember()` re-checks the `org_id` claim of the
  verified ID token server-side against the same list. The parameter we
  send — or the choice made at Auth0's prompt — is a request; the claim is the
  proof. Nothing about membership is ever taken from a query string, header,
  or anything else the browser controls.
- **Allowlist** — `AuthorizedEmail` in PostgreSQL, managed at
  `/admin/authorized-emails`. Emails are stored trimmed and lowercased behind
  a unique index, so casing and whitespace can't produce a second row or slip
  past a lookup.
- **Where it's enforced** — `getCurrentUser()`, which every server-rendered
  page and API request already funnels through. Both checks run there on
  every request, so **removing an email takes effect on that person's next
  request**; an already-issued session cookie buys nothing. `User.authorized`
  is kept in step with the answer so the existing queries that read it stay
  correct.
- **Registration** — an Auth0 Pre-User-Registration Action calls
  `POST /api/auth/registration-check` (bearer secret, 5s timeout, fails
  closed) so an unauthorized address can't create an account at all. The
  Action holds a URL and a secret, never database credentials, and the
  endpoint answers with nothing but `{"allowed": true|false}` — it never
  returns any part of the list. See `auth0-actions/README.md`.
- **Refusals** — every rejected login, signup, or request from a revoked
  session lands on `/access-denied`, which shows one plain message and never
  a raw 400, a `CallbackHandlerError`, an Auth0 stack trace, or a Prisma
  error. The two callback errors that look alarming — an organization
  rejection, and `Missing state cookie` — are *expected* when someone tries a
  personal account; they're caught by the SDK's `onCallback` hook and turned
  into that page. State, nonce, and CSRF validation are untouched.
- **No session survives a refusal** — the SDK writes its session cookie after
  the `onCallback` hook returns, so `src/proxy.ts` strips it from any response
  redirecting to `/access-denied`. That is what makes "no application session
  is created after a failed authorization" true rather than merely intended.
- **Attempts are recorded** — see Access attempts below.
- Emails listed in `ADMIN_EMAILS` are adopted into `AuthorizedEmail` on first
  use (as a visible, suspendable row rather than an invisible exception), so a
  brand-new deployment has a way in. They still have to be organization
  members: this is a source for the allowlist, not a bypass of the model.

## Admin CMS (`/admin`)

- **Content management** — categories (with drag/position/type-to-reorder),
  series, videos (direct upload via TUS + import from an existing Bunny
  Stream library), and files (small uploads or link-by-URL for larger
  files hosted directly in Bunny).
  - **Files can be picked in bulk.** Each one gets its own title box,
    pre-filled with the filename minus its extension and editable before
    uploading — only the extension is stripped, since reformatting
    underscores or capitalisation is guessing at what someone meant to call
    it. Rows can be removed before starting, and more files added to a queue
    already listed.
  - They upload **one at a time, not as one batch**: the server's size cap
    is per request, so batching would make the limit worse, not better. A
    file the server rejects reports against its own row and the rest carry
    on; successful rows clear and failures stay put with the reason, so a
    partly-failed batch is retried without re-picking everything.
- **Bulk actions & filtering** — multi-select Publish/Unpublish/Delete and
  a title filter box on the series/video/file lists; series can be
  recategorized individually or in bulk. "Schedule publish…" sets a
  future `publishAt` across the whole selection in one prompt.
- **Audit log** (`/admin/audit`) — an append-only record of admin/editor
  actions, exportable as CSV or JSON.
- **Plugins** (`/admin/plugins`) — a WordPress-style list of the optional
  member features above, each with a site-wide Active/Inactive toggle plus
  per-category overrides (nearest-ancestor override wins, falls back to the
  site-wide default) — e.g. disable Comments just under "Kids".
- **Permissions** (`/admin/permissions`) — a phpBB/WordPress-style builder:
  define named groups as a custom bundle of capabilities (manage
  categories/series/videos/files, publish content, moderate comments,
  manage users/permissions/plugins, view audit log), then assign a group to
  a user site-wide or scoped to one category (and everything under it) or
  one series. This sits alongside a simpler built-in per-category/series
  "content-editor" grant in `/admin/users`. The real `ADMIN` role always has
  every capability and can only be granted by another `ADMIN` — a custom
  "manage_users" group can't be used to self-promote.
- **Granular viewing permissions**: a series or video's edit page can
  restrict viewing to specific permission groups ("roles") and/or specific
  people by email, layered on top of the plain "Members only" checkbox. As
  soon as any such grant exists for an item, "Members only" no longer gates
  it — only the granted roles/people (and admins) can view it. Files aren't
  covered — they stay governed by their own "Members only" flag.
- **Draft mode for series edits**: a series' edit page has a "Save as draft"
  action alongside "Publish now" — it stages the form's field values in a
  single pending `DraftRevision` row (upserted, not versioned) without
  touching the live series. A banner shows the pending draft with "Load
  into form" and "Discard" actions; publishing clears any staged draft.
  Scoped to series only — videos are edited inline in the video list rather
  than through a comparable multi-field form.
- **Hide content**: a series, video, or file can be marked `hidden` from its
  admin edit page, independent of `published`/`memberOnly`. Hidden content is
  excluded from every guest- and member-facing listing, search, RSS/podcast
  feed, and direct URL — it behaves like it doesn't exist for anyone except
  admins/editors managing it in `/admin`.
- **Member content hidden from guests by default**: `memberOnly` series and
  videos are excluded outright from all public listings (homepage, category
  pages, search, trending, related/up-next, RSS) for anyone not logged in —
  a guest browsing the site never sees that the content exists. Logged-in
  members see it normally. Visiting a member-only item's URL directly still
  shows a "log in to view" gate rather than a 404, so a shared link still
  invites sign-up.

- **Closed captions** — a "Captions" button on each row of the video list
  opens a panel for uploading a `.vtt`/`.srt` track (1MB cap), labelled by
  language code, and removing tracks later. Not a plugin and not stored
  locally: tracks live in Bunny Stream, keyed by `srclang`, and its embed
  player shows a CC toggle automatically once one exists. Distinct from the
  Transcripts plugin, which is a searchable text panel beside the video
  rather than subtitles on it.

- **Automatic transcription** — **Transcribe it for me**, beside the
  transcript box on a video. Transcripts have been hand-typed since they
  shipped, which in practice means most videos have none and the search that
  reads them finds nothing.
  - It **queues rather than transcribes**: an hour of audio takes minutes,
    which is longer than a request may live. A scheduled job takes one video
    per run, so a backlog drains over successive runs instead of one request
    being killed halfway. An attempt that dies leaves the video in RUNNING;
    anything stuck there for half an hour is queued again by the next run.
  - It needs a **speech-to-text service**, named by `TRANSCRIBE_API_URL`.
    Any service taking a multipart POST with a `file` field and answering
    `{ "text": ... }` works — hosted, or a Whisper server on a machine in the
    office, in which case no audio leaves the building. Unset, the button is
    refused and says so.
  - The audio sent is the video's **MP4 rendition**, passed through this
    server rather than the service being pointed at a media URL: those URLs
    are signed and short-lived, and handing a third party a key to the library
    is a different thing from handing it one file. A video with no MP4
    rendition says so rather than failing obscurely, and a file over the
    service's size limit is refused here — with the size, in a sentence —
    rather than by somebody else's server.
- **Comment moderation** (`/admin/comments`, needs `moderate_comments`) — a
  queue of every reported and/or hidden comment, scoped to a moderator's own
  categories/series unless they hold a site-wide `moderate_comments` grant
  (or are `ADMIN`). "Hide" removes a comment from public view without
  deleting it; "Delete" is permanent, same as the existing per-comment
  delete action.

- **Downloads** (`/admin/downloads`, needs `manage_plugins`) — who may
  download (any member, or named groups/people), where the button appears
  (web, installed app, or both), and the suggested per-device storage cap.
  Which *videos* may be downloaded is set per category/series/video on their
  own edit pages. See Downloads above.

- **Who can sign in** (`/admin/authorized-emails`, needs `manage_users`) —
  the email allowlist: add, search, suspend/reinstate, and remove, with who
  added each address and when. Paginated. Refuses to remove the last active
  address, which would otherwise lock everyone out of the admin area. Named
  for the question it answers, to keep it distinct from **Members & roles**
  (`/admin/users`) beside it — that page is accounts, roles, editor grants,
  and pending login attempts, and its Grant/Revoke buttons write to this
  list, which is the one the app actually checks. Also shows the active
  `AUTHORIZATION_MODE` and its banner when relaxed or reshaped from the
  default `BOTH`.
  - Any address can be flagged **Guest** (`organizationExempt`), letting that
    one person in on an ACTIVE entry alone, without organization membership —
    a "Make guest" / "Require organization" button per row. See Auth above.
  - A **"Guest sign-in link"** card at the top toggles `/auth/guest` open or
    closed, off by default. It has to be open before a guest link is any use
    to anyone: the normal Log in button still names the organization and
    turns a non-member away before this list is ever checked.

- **Access attempts** (`/admin/access-attempts`, needs `view_audit_log`) —
  refused logins, signups, and requests from revoked sessions: when, email,
  provider, attempt type, which of the two checks failed, and the reason.
  Paginated server-side with search by email and filters by reason and date,
  a mark-reviewed action, and a prune button. No credential material of any
  kind is stored — no tokens, codes, or passwords — and records are pruned
  after 90 days by the daily cron.

- **Share links** (`/admin/share-links`, needs `share_content`) — every share
  link on the site, whoever created it: target, owner, public or private,
  recipients, whether it grants access, open count, and a Revoke button
  (audited). Filterable by active vs revoked/expired, and can create a link
  for any series or video from a picker. See Share links above.

- **Homepage rows** (`/admin/home-rows`, needs `manage_plugins`) — turn any
  of the homepage's built-in rows (Continue watching, Because you watched,
  Trending, Recently added) on/off and rename them, plus add curated rows
  pointing at a specific category or tag. Continue watching (when shown)
  always renders directly above the category/series browse list, which
  itself isn't reorderable; every other row reorders and appears below it,
  in the order configured here.

- **Webhooks** (`/admin/webhooks`) — admin-configured outgoing URLs that get
  a JSON POST whenever a series or video is published; optionally signed
  with a secret as an `X-Webhook-Signature` header (hex HMAC-SHA256). Needs
  the Webhooks plugin enabled in Plugins.

- **Trash** (`/admin/trash`) — deleting a category, series, video, or file
  moves it to trash instead of removing it, so a mistake is recoverable.
  Restore brings it back exactly as it was; permanent delete is
  irreversible and, for a video/file, is also the point its underlying
  Bunny Stream/Storage asset actually gets removed — trashing alone leaves
  it in place. Requires holding at least one of the four content-management
  capabilities (`manage_categories`/`series`/`videos`/`files`) site-wide, or
  being `ADMIN`; see the technical note below on what trashing a category or
  series does (and doesn't do) to what's inside it.

- **Slug aliases** — renaming a series or video's slug from its edit page
  records the old slug, so a link shared before the rename 301s to the
  current one instead of 404ing, automatically.

## Admin analytics (`/admin/analytics`)

- Needs the `view_analytics` capability. Shows total views over a selectable
  window (7/30/90 days, `?days=`) plus the top 10 series and top 10 videos
  by view count in that window, built from the same timestamped view log
  that powers the homepage Trending row.
- Each top video also shows a **watch-through rate**: the share of that
  window's watch-progress rows for the video that are marked completed.
  It reuses the existing heartbeat data rather than adding tracking, and is
  omitted entirely (not shown as 0%) for a video with no progress recorded
  in the window, so a stale view count can't be paired with a misleadingly
  precise 0%.
- **Most looked-up hymns** answers the question a hymn list can't: what does
  this congregation actually sing? Counted when a hymn is really opened — its
  own page, a book opened at its number, or put on the projector — and named
  by the book's indexed contents, so a whole-book hymn reads as itself rather
  than as its book.
  - Counted **in the browser**, not when a page renders: hovering a link
    prefetches it, so a server-side count would largely be a count of mice.
    The honest cost is the other direction — a blocked request means an
    opening goes uncounted — which is the right way round for a number
    nothing depends on.
- **Export CSV** downloads the same top series, videos and hymns for the
  selected window as a CSV (or JSON) file, for pulling into a spreadsheet or
  a board report.

## Scheduled jobs

All nineteen share one `CRON_SECRET` bearer-token guard, and in production an
unset secret makes them answer 503 rather than run unguarded. Times are the
ones in `vercel.json`.

- `/api/cron/transcribe` (02:00): works through the transcription queue.
  Transcribing an hour of audio takes minutes — longer than a request is
  allowed to live on most hosting, and far longer than anybody should watch a
  spinner. Pressing the button queues; this picks it up.
- `/api/cron/sermon-drafts` (02:40): writes sermon drafts that weren't
  written when they were asked for — normally none, since a draft is written
  straight after the request. Up to three tries each, then marks it as given
  up so it can be asked for again.
- `/api/cron/ticket-holds` (03:15): lets go of held places on paid events
  that nobody paid for, and moves the waiting list into them. Holds are
  normally let go within minutes, by the checkout closing or somebody opening
  the event; this catches the events nothing touched.
- `/api/cron/broadcasts` (03:45): finishes anything left half-sent, for the run
  that stopped because somebody closed the tab. A half-delivered "no service
  tomorrow" is worse than none, because the people who got it assume everyone
  did.
- `/api/cron/extend-events` (04:00): pushes every repeating event's horizon
  forward a day. Without it a weekly Bible study quietly stops appearing six
  months after somebody set it up, and the first anyone knows is a member
  asking where it went.
- `/api/cron/retention` (04:45): deletes what is past the period chosen for
  it at `/admin/retention`. With no periods chosen — how every site starts —
  it deletes nothing.
- `/api/cron/follow-up-sweep` (05:00): turns yesterday into jobs — connect
  cards, first-time registrations, people quietly missing from their group.
  Idempotent by source and reference, so running it twice raises nothing twice
  and a dismissed card never comes back.
- `/api/cron/next-steps` (05:10): ticks the newcomers' path from what the
  records show, raises a follow-up for anybody who has sat on a step too
  long, and closes the cards nobody needs any more. Keyed on (newcomer, step)
  both ways, so running it twice changes nothing.
- `/api/cron/sync-schedules` (05:30): imports every Google Sheets schedule
  whose interval has elapsed. Only schedules actually due are touched, so
  running it more often costs one query and no Google API calls.
- `/api/cron/sync-video-status` (06:00): polls Bunny for every video still
  stuck in `PROCESSING` and applies the same status/duration/thumbnail update
  the admin's manual "Sync from Bunny" button does, so a video that finished
  encoding doesn't sit unprocessed until someone clicks refresh. Never touches
  `published` — an admin still decides when to publish.
- `/api/cron/weekly-email` (06:30): sends the weekly email on the chosen day,
  when it is switched on. A second run carries on with this week's rather
  than starting another.
- `/api/cron/reading-reminders` (06:40): the morning nudge for reading plans.
  Each person's place on each plan is marked as nudged for the day before
  anything is sent, so a second run, or two at once, sends nothing more.
- `/api/cron/sync-video-feeds` (07:15): imports whatever is new on every
  switched-on feed. A feed whose payload hasn't changed does no writes and no
  second API call.
- `/api/cron/notification-digest` (13:00): batches queued daily-digest push
  notifications — see Notifications above.
- `/api/cron/signup-reminders` (16:10): reminds everybody with a place on a
  sign-up sheet or meal train tomorrow. Each place is marked before anything
  is sent, so a second run sends nothing more.
- `/api/cron/concern-chase` (07:40 and 19:40): reminds the safeguarding leads
  about any concern nobody has opened in twelve hours. Each concern is claimed
  before anything is sent, so a second run sends nothing more.
- `/api/cron/pastoral-reminders` (08:10): tells whoever's turn it is when a
  pastoral visit comes due, and the leads and the rota a month, six months
  and a year after a death. Each reminder is claimed before it's sent, so a
  second run sends nothing more.
- `/api/cron/course-reminders` (16:25): tells everybody on a course about
  tomorrow's session. Each session is claimed before anything is sent, so a
  second run sends nothing more.
- `/api/cron/schedule-reminders` (18:00): tells people what they are on for
  tomorrow. It looks only at tomorrow, which is why it is a daily job rather
  than an hourly sweep — running it twice sends twice.

## Query Monitor (`QUERY_MONITOR_ENABLED` env var)

- A WordPress-Query-Monitor-style debug bar, fixed to the bottom of every
  page: request elapsed time, the number of Prisma queries run and their
  total time, a per-query breakdown (model.operation, a truncated args
  preview, duration), and process memory (heap/RSS).
- Two switches gate it, both required:
  - The `QUERY_MONITOR_ENABLED` environment variable (must be `"true"`,
    case-insensitive — `TRUE`/`True` work too; anything else, including
    unset, is off) — the deploy-level kill switch, matching WordPress's
    `WP_DEBUG` rather than a database-toggled `Plugin`. Flipping it requires
    a redeploy; `/admin/query-monitor` can only report its current value.
  - A DB-backed admin switch, toggleable right on `/admin/query-monitor`
    (`manage_plugins` capability) with no redeploy needed — e.g. to hide the
    bar during a live demo and bring it back a minute later. Stored as a
    `Plugin` row with slug `"query-monitor"` (`QUERY_MONITOR_ADMIN_SLUG` in
    `src/lib/query-monitor.ts`) reusing the existing table/shape, but
    deliberately left out of `PLUGIN_META` — it's an ops tool with no
    per-category meaning, so it doesn't appear on `/admin/plugins` or get a
    "Category overrides" control (`/api/admin/plugins` explicitly filters to
    `PLUGIN_META`'s own slugs to keep it out). Defaults to on (fails open)
    the first time, so setting the env var alone is enough to see the bar
    without a trip to this page first.
- Even when both switches are on, the bar only renders for logged-in
  `ADMIN` users — query text/args and timings can hint at internal schema
  and data shape, so (unlike WordPress's Query Monitor, which is itself
  also capability-gated) it's never shown to members or guests regardless
  of either switch.
- Query capture is a Prisma Client Extension (`src/lib/db.ts`) wrapping
  every model operation; it's a no-op passthrough unless the env flag is
  on — checking the admin switch too would mean a DB read on every single
  query, so recording is gated on the env flag alone and the admin switch
  only affects whether the bar renders. The per-request tally
  (`src/lib/query-monitor.ts`) uses React's `cache()` — the same
  request-scoping primitive `getCurrentUser()` already relies on — so
  concurrent requests never mix each other's counts. Raw `$queryRaw`/
  `$executeRaw` calls (e.g. `categoryChainIds`) aren't model operations, so
  they aren't captured by this instrumentation.
- Next.js's App Router reuses the root layout's previous render across
  client-side (`<Link>`) navigations rather than re-executing it — "partial
  rendering" — so without help the bar would keep showing whichever page
  triggered the last full/hard load. `QueryMonitorRefresher`
  (`src/components/query-monitor-refresher.tsx`), rendered alongside the
  bar, forces a `router.refresh()` on every path change so the layout (and
  the bar with it) recomputes against each page's own request. Only mounted
  when the bar itself is — i.e. never for anyone but an enabled-and-`ADMIN`
  viewer — so it costs nothing for ordinary visitors.

## Campaigns and pledges (`/admin/giving/campaigns`)

Giving records what arrived. It could not answer "we asked for £400,000, where
are we?", which is the question a building appeal is actually run on.

- **Three numbers, never added together.** The target asked for, the amount
  pledged, and the amount received are kept apart everywhere — in the data, in
  the API, and on the screen, where *received* is first and largest and
  *promised* is labelled "not money". A church that reads £400,000 promised as
  £400,000 in the bank signs a contract it cannot pay for, and the way that
  happens is one big number on a dashboard.
- **A pledge is never income.** Nothing adds one to a giving total. What it adds
  is *outstanding*: promised minus what pledgers have actually given, floored at
  zero so a campaign whose pledgers gave extra does not report a negative debt.
- **Unpledged giving counts.** Most people give to an appeal without filling in
  a card, so the received total is all the settled money to the campaign's fund
  within its dates. How much of it came from pledgers is reported separately,
  because the two answer different questions.
- **Over-giving is not an error.** Somebody who promised £500 and gave £700 has
  given £700. The progress bar stops at full; the figure beside it does not.
- **A second pledge amends the first.** One live pledge per household per
  campaign, enforced by a unique index — a change of mind that added instead
  would double what the church believes it has been promised.
- **"Behind" is arithmetic, not a judgement.** It compares what has arrived with
  the instalments due by today and reports a figure for somebody to look at.
  Nothing changes a pledge's status on the strength of it: a person three weeks
  late may have been in hospital.
- **An instalment falls due on its date**, so a monthly pledge from 1 January has
  three due by 15 March. Capped at the number the pledge contains, so a finished
  promise does not accrue phantom arrears, and the last instalment absorbs the
  rounding so nobody looks a penny short after two years.
- **Public totals carry no promise and no name.** A campaign can publish what has
  arrived and what was asked for; the pledged figure, the outstanding figure and
  the pledge count never leave. The public object is built field by field rather
  than by deleting from the treasurer's one, so a figure added later is absent
  until somebody decides otherwise.
- **A member sees their own pledge and nobody else's** — returned as a list of at
  most one rather than a flag, so a page cannot total what it was never handed.
- A cancelled pledge is kept and flagged, not deleted: a campaign's history is
  the pledges it had, not only the ones that worked out. Their money still counts
  toward the appeal.

## Gift Aid (`/admin/giving/gift-aid`)

A UK church may reclaim the basic-rate tax on an eligible donation, which adds
25% to it. Recording the gifts was never enough to do that.

- **A fund being eligible is not enough.** `taxDeductible` on a fund says the
  fund qualifies; HMRC needs a declaration from the *individual*. Statements
  filtered on the fund alone, which is the right thing for a donor's own record
  and overstates what can actually be claimed.
- **Three conditions, not one**: a live declaration covering the day the gift was
  given, an eligible fund, and not already on a claim. The last is what stops a
  second claim taking the same donation twice.
- **A withdrawal is about the future.** Gifts given before it stay claimable. A
  withdrawal is not a statement that the donor never paid tax, and treating it
  as retroactive would mean repaying claims that were correct when made. The
  date is asked for rather than assumed to be today, because somebody ringing in
  March to say they stopped paying tax last September is describing September.
- **The blocked list gets as much room as the claim**, ordered by what it is
  worth rather than by how many gifts: forty £2 collections above one £5,000 gift
  with no declaration sends somebody after the wrong thing. Each reason says
  whether anybody can do something about it — "nobody is named as the giver" is a
  question somebody can answer, "the fund isn't eligible" is not.
- **A gift with nobody named cannot be claimed at all**, however eligible its
  fund, because HMRC claims against a person. Reported rather than dropped,
  because somebody usually knows who put the envelope in.
- **The claim rounds down.** 25% of an odd number of pence is not a whole number
  of pence, and rounding up claims money that is not owed. Computed on the total
  rather than per gift, so a hundred small donations do not lose a fraction each
  and arrive at a figure HMRC disagrees with.
- **Claiming is one transaction**, and the gifts are stamped inside it on
  condition they are still unclaimed. Two treasurers pressing the button at the
  same moment produce one claim and one honest refusal — a double claim to HMRC
  is a repayment and a letter.
- **A name and address is kept as declared**, not read through the household:
  HMRC wants the address the declaration was made from, and a family that moves
  in 2028 must not retroactively alter a claim submitted in 2026.
- **The schedule is a file, one line per donor**, which is the shape HMRC's own
  form takes. It comes out of the same function the screen uses, so the figure
  the treasurer saw and the figure the church sends are the same arithmetic.
- **What is running out of time has its own list.** A donation that passes the
  four-year deadline is money the church was owed and cannot now ask for.
- An unsent claim can be deleted, which releases its gifts. A submitted one
  cannot: a claim HMRC has seen is a thing that happened, and deleting it while
  the money is in flight is how a church ends up unable to explain a payment into
  its own account.
- Verbal declarations are listed separately, because HMRC requires written
  confirmation to the donor and a church needs to find the ones still owed a
  letter.

## Receipts and payments (`/admin/giving/accounts`)

Every piece of this had existed for a while — gifts by fund, Gift Aid claims
HMRC had settled, expenses with a paid date, transfers between funds, a
restricted flag on each fund — and nothing assembled them. A church could see
what arrived, what it spent and what was left in each fund, and still had
nothing to hand its annual meeting or an independent examiner. This is the
statement: opening balance, receipts, payments, closing balance, for one
financial year, in restricted and unrestricted columns.

Three of its four rules are inversions of rules that hold elsewhere in the app,
which is the whole difficulty of the thing.

- **Cash, not commitment.** A payment counts on the day the money left, by
  `paidOn` — the exact opposite of the budget report, which counts by
  `incurredOn` because a budget answers "what did this year cost?". This
  answers "what moved through the bank?". An invoice approved in December and
  paid in January belongs to December's budget and to January's receipts and
  payments, and getting it backwards produces a statement that cannot be
  reconciled against a bank statement — the one thing it must do.
- **Agreed and not yet paid is a liability, never a payment.** It appears under
  its own heading, outside the columns. A statement that counted it would not
  add up against the bank; one that left it out would hide what the church
  owes. It is judged on the dates rather than the row's current status, so a
  bill approved in December and paid the following February is a liability at
  31 December — which is what it was, whatever it looks like when the report is
  run months later.
- **A transfer between funds is neither a receipt nor a payment.** It moves
  money between the columns and nets to zero across them. Counting one as
  income is how a church reports the same £10,000 twice.
- **Restricted and unrestricted are separate columns, and the restriction
  follows the money** — including the Gift Aid. A claim is apportioned across
  funds in proportion to the gifts it was claimed on, because tax recovered on
  a restricted gift carries the restriction with it. A single "general income"
  line for Gift Aid would quietly move restricted money into the unrestricted
  column, which is the breach the restricted-fund rules exist to prevent. The
  apportionment gives the whole remainder to the largest share, so the parts
  add back to the penny.

Also:

- **Youth trips are a receipt on their own line.** Each payment towards a
  trip counts on the day it came, in the column of the trip's fund, and each
  refund comes off on the day it went back — so a refund in January doesn't
  rewrite the year before.
- **Hall hire is a receipt on its own line.** A hire invoice marked paid counts
  on the day it was paid, as Hall hire, in the column of the fund chosen for
  the hire. A deposit is not income while it's held, and not when it's
  returned; one kept — for a broken window, say — is Hall hire on the day it
  was kept. Deposits held are totalled on the hire screen, for reconciling
  against the bank.
- **Fees for baptisms, weddings and funerals are receipts, not gifts.** A fee
  marked paid at `/admin/occasions` counts on the day it was paid, on its own
  line after the funds' gifts, in the column of the fund it was paid into —
  unrestricted unless one was chosen. It never becomes a `Gift`, so it is
  never on a giving statement or a Gift Aid claim. Marking it unpaid again,
  to put right a mistake, takes it back out and is audited.
- **The financial year is not the tax year.** Gift Aid runs on HMRC's, fixed at
  6 April; the accounts run on whatever year the church adopted, often 1
  January and often not. Treating them as one is how a statement ends up
  covering the wrong twelve months. The year start is chosen on the screen, and
  a year that straddles two is labelled for both — "the 2026 accounts" means
  different twelve months to two churches a mile apart.
- **The statement says whether it closes.** The closing balance is worked out
  twice by different routes — once as opening plus the year's movements, once
  from the whole history up to the year end — and the screen says loudly when
  they disagree, rather than printing figures nobody can trust. It catches a
  date-boundary mistake, which is how this sort of report usually goes wrong: an
  opening balance taking the first day of the year and the receipts taking it
  too counts that day twice, and every total still looks plausible. It is not a
  check for missing data and cannot be, which is written down so nobody reads
  more into a tick than it means.
- **Gift Aid counts on the day HMRC settled it**, not when it was claimed. A
  claim HMRC has not paid is not a receipt, however certain it looks.
- **A spreadsheet of the same figures** is a download away, because an examiner
  asks for something they can open and a church that cannot produce one types
  the figures out again by hand, which is where transcription errors come from.
  If the statement does not reconcile, the warning is written into the file as
  well as shown on the screen: the spreadsheet is what gets emailed on, and a
  figure nobody can trust must not travel alone.
- **Read-only, and not read-audited.** There is no POST: giving one would
  invite somebody to adjust a figure rather than correct the entry it came
  from. And the read log covers screens that identify a person, which this one
  does not — every figure on it is a total.
- The year picker offers only the years there is anything to report on. Every
  year since 1970 in a dropdown is how somebody files the accounts for 1994 by
  accident.

### Assets and liabilities, the other half of the filing

A receipts-and-payments charity files **two** statements, and an examiner asks
for both: the account above, and what the church holds and owes at the year
end. Shipping the first alone was half a filing.

- **The cash figure is taken, not worked out again.** It is the closing balance
  from the account above, and the approved-and-unpaid figure is that same
  account's liability line. A discrepancy between two statements about a figure
  they share is what an examiner spots first and the church cannot explain, so
  there is only ever one computation of each.
- **What HMRC owes is derived too**: Gift Aid claims submitted by the year end
  and not settled by it, judged on the dates rather than the row's current
  state, so a claim sent in November and paid the following March is a debtor at
  31 December. A claim nobody has sent is not a debtor — HMRC owes nothing until
  it has been asked. Those are deliberately left in the unrestricted column: a
  claim row does not carry the gifts it was claimed on, and understating
  restricted funds is the error that cannot cause a breach.
- **The building, the minibus and the loan are typed in**, because no
  transaction in this app implies them. They carry a year end of their own, one
  figure per item per year end, so a correction replaces a figure and a new year
  is a new row — last year's statement has to keep saying what it said.
- **A missing year's figure is carried forward and labelled.** The church still
  owns the hall, so the line still appears, but it says "carried forward from
  2022-12-31" on the line, in the warning above the table, and in the
  spreadsheet. A valuation that is silently four years old is how a balance
  sheet goes quietly wrong; one that says where it came from is a prompt to go
  and check.
- A year end for the *current* year is accepted even though it has not arrived:
  a treasurer looking at 2026 in October has every reason to attach a valuation
  to 31 December 2026. What is refused is a date more than a year out, which is
  the typo — 2206 for 2026 — rather than the ordinary case.
- Holdings can be deleted, unlike a membership entry or a fund transfer, because
  a valuation is not a record of something that happened: a figure entered
  against the wrong year is noise, and leaving it would carry it forward into
  every later statement.

## Restricted funds and what is left in each (`/admin/giving/funds`)

The app recorded income per fund and expenditure per fund and never subtracted
one from the other. It held every number needed to answer "how much of the
building fund is left?" and could not answer it — which is the question a church
asks before it commits to a roofer, and the reason `Expense.fundId` existed as a
column nothing read.

- **A restricted fund cannot be approved into deficit.** A restricted fund is
  money given for a stated purpose; in England and Wales that is a trust, and
  spending it elsewhere is a breach rather than an irregularity. Churches commit
  one not by dishonesty but by having a single bank account and no per-fund
  balance anywhere. So approving a cost a restricted fund can't carry is
  refused, with the shortfall named and both ways out offered: move the cost to
  another fund, or top this one up and approve it then.
- **Recording is never refused; the decision is.** The same split as the budget
  overspend next door and for a sharper reason — refusing to write a cost down
  does not stop the money leaving, it stops the money being known about, which
  makes the church's own books the last place the truth appears. Approving, by
  contrast, is a decision being taken now, and that is where a control belongs.
  A cost against an empty restricted fund is recorded, shown, and not approvable
  until somebody acts.
- **Two figures per fund, never added.** *In the fund* is money that has moved.
  *Once agreed bills land* also subtracts what has been approved and not yet
  paid, and it is the one every decision is taken against: a church reading only
  the first commits the same money twice, quite innocently, three weeks apart.
  What is awaiting approval is shown and subtracted from neither — nobody has
  agreed to it, so treating it as spent would hold a fund hostage to a claim
  that may well be turned down.
- **An unrestricted fund may go overdrawn, and is told so.** The general fund
  going negative is bad news, not a rule breach, and a church that cannot record
  bad news has no way of acting on it. The two cases get different sentences,
  because they are different problems.
- **A restricted fund has to say what the money was given for.** A restriction
  with no stated purpose cannot be enforced by anybody: nothing says which costs
  are within it, which makes it a label rather than a rule. Asked for at the
  moment the flag is set, where somebody still knows the answer — including when
  clearing the purpose of a fund that is already restricted, which is the same
  mistake from the other end.
- **Money can be moved between funds, and the reason is required.** Without
  transfers a church whose trustees have released part of a designated fund has
  no way to say so, and will mis-file the costs against the general fund
  instead — a worse record than a transfer with a reason against it. Moving
  money out of a restricted fund is the entry somebody has to explain years
  later, so the authority ("Trustees, 4 March") is required rather than
  optional, exactly as a rejected claim must say why. Taking out more than a
  restricted fund holds is refused; an unrestricted source may be taken
  negative, because with one bank account a transfer only reallocates claims on
  the same pot, and refusing it would stop a church recording a decision its
  trustees actually took.
- **A transfer is never edited or deleted.** Correcting one means a transfer the
  other way, which leaves both entries and the reason for each on the record.
  Editing would quietly rewrite the explanation of why a restricted fund got
  smaller, which is the single thing anybody will want to read back.
- A cost may name no fund at all, and most do: the electricity bill answers to a
  category budget, not to an appeal. Those are never touched by any of this.
- The balance is recomputed from the stored rows at the moment of the decision,
  never cached: a balance one request out of date is a balance that lets the
  second of two simultaneous approvals through.

## Money out (`/admin/expenses`)

Giving, Gift Aid and campaigns made the income side of a treasurer's job good.
None of it said where a penny went, so the church could see what arrived and not
what it spent — half an answer to the only question the annual meeting actually
asks. Expenses, reimbursements and budgets are the other half.

- **Nobody approves their own claim.** The load-bearing rule, and the reason
  there is a rules module rather than a few extra columns. A volunteer who can
  wave through their own reimbursement is a fraud route of the kind an auditor
  finds years later rather than a colleague finds next week. It is a refusal,
  not a warning, and it holds for the treasurer too. The check runs against the
  row as stored and the user as signed in, so an approver id in a request body
  is worth nothing. The screen says so in words on the claimant's own claim
  rather than offering a button that fails — a control somebody only discovers
  by tripping over it is one they work around.
- **Approved is not paid, anywhere.** A budget answers "what have we committed
  to?" and a bank statement answers "what has left?". Reporting either as the
  other means double-spending or believing the church is poorer than it is, so
  the two travel together: *paid out* (money that has left), *agreed, not yet
  paid* (still in the account), and a position given twice — the bank's, and the
  one once the agreed bills land. Their sum is never printed as a single "spent"
  figure, which is what a component test asserts.
- **Over budget is reported, never refused.** A boiler fails in February
  whatever the budget said, and refusing the entry does not stop the money going
  out — it stops the money being recorded. So a category goes over, says by how
  much, and sorts to the top. The percentage is deliberately uncapped: unlike a
  pledge, where going past the target is generosity, here flattening 140% to
  100% hides the one thing the report exists to show.
- **Spend counts by the date the cost was incurred**, not the date it was paid.
  A December invoice settled in January belongs to December; a church that files
  it by the payment date finds its December figures change after the year has
  closed.
- **A rejection has to say why.** A claim refused with nothing written is one the
  claimant asks about in the car park, where the person who refused it cannot
  remember. Rejected claims keep the refusal on record and can be reopened, so a
  mistake is not final.
- **The queue is oldest first, not biggest.** A volunteer who is out of pocket is
  out of pocket whatever the amount, and a queue sorted by size leaves the small
  claims for ever — which is how people stop claiming and quietly subsidise the
  church instead. For the same reason, seeing your own claims needs no
  capability: anybody signed in can file one and watch where their £8 got to.
- **Everything lands waiting for approval, including what a treasurer enters.**
  It looks like a formality until the day somebody asks who agreed to a £9,000
  payment and the answer is a timestamp rather than a shrug.
- A future-dated cost is refused: next March's spend is a plan, and a budget that
  counts plans double-counts when the thing is actually bought. Amounts are whole
  pence, as everywhere else money is handled.
- The receipt field holds a *reference* — where the paper is filed — and says so
  in the box. Storing the receipt itself is a document-management problem, and
  pretending otherwise would have the church believe its receipts were safe here.
- Approving and paying are both conditional updates, so two people pressing
  together produce one approval rather than the second overwriting the first's
  name, and nothing is paid twice.
- **Categories and budgets are set on the screen, not in a seed file**, because
  a feature whose first requirement is a database insert is one no church
  starts using. A budget may be left empty, which means nobody has decided —
  not that nothing is allowed, which a zero would say, and which would report
  the category as instantly over. A closed category stays listed, struck
  through, and can be reopened: deleting it would take its history with it.
  Setting a budget refuses a typo rather than accepting it, because `NaN`
  serialises to `null` and the obvious code silently clears the budget instead.
- **Expense categories are separate from giving funds.** A church collects into
  a building fund and spends on a roofer; one table for both gives a chart of
  accounts where every row means one of two things depending on its sign. An
  expense can still name the fund it comes out of, where a church earmarks that
  way.

## Security

### Who looked, not just who changed

The audit log has recorded writes since the beginning. Reads are now recorded
too, for the handful of screens that identify a person: the giving records, a
giving statement, a household's details, a children's register, a text
conversation, the safeguarding register, why a clearance was withdrawn, and a
small group's attendance roll.

- **Only reads that identify a person.** The catalogue, the events list and the
  hymn index are not audited. A log that records everything is a log nobody
  reads, and a log nobody reads is worse than none, because it gets mistaken for
  oversight.
- **One line per look, not per row**, and coalesced: opening the giving page is
  one entry rather than four hundred, and refreshing it five times in a minute
  is still one look. Coming back after lunch is a second — which is the
  distinction somebody reviewing the log actually cares about.
- **The log does not repeat what was read.** It says "the giving records", never
  "Ruth Bell's £50". There is no column it could hold one in. That is what stops
  an oversight record becoming a second, more widely readable copy of the data it
  exists to protect. Where one person or household is the subject, their id is
  recorded and nothing else — an id is resolvable only by somebody who already
  has access to that record.
- **A failed log never fails the read.** If the write cannot happen, the page
  still loads. A church whose treasurer cannot open the accounts because a log
  table is locked will have the logging taken out by the end of the week, which
  is a worse outcome than a missing row.
- **Two questions, and only two.** `GET /api/admin/read-log?subject=<id>` answers
  the one a complaint starts with: who has been through this record. Without the
  parameter it answers the other: what has each member of staff been reading.
  There is deliberately no flat feed of every look — a wall of entries hides the
  single pattern worth noticing, which is somebody going through records their
  job does not touch.
- Behind `view_audit_log`, like the write trail, but its own table and its own
  endpoint: "who read this" and "who changed this" are asked by different people
  for different reasons, and folding them together buries the rarer one.
- Kept a year, then swept by the nightly digest job. The question it answers is
  asked after a complaint, which does not arrive within a fortnight — but a read
  log that grows for ever is one nobody can query and a liability of its own.
- **Two things deliberately not audited**, written down so the list cannot
  quietly grow to cover everything: the member directory, where everybody listed
  opted in field by field and every member may read it; and a member's own data
  export, where the reader and the subject are the same person.


The decisions that hold, and where each one lives. An audit in September 2026
found no authorisation bypass, injection or leaked secret; what it found was
the hardening below, all of which is now in place.

- **Every response carries the headers** a site should: `X-Frame-Options:
  SAMEORIGIN` and `frame-ancestors 'self'` (the reader and players frame this
  origin's own pages; nobody else may), `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy`.
  Set in `next.config.ts`; HSTS comes from the platform. There is no
  script-source CSP yet — the inline scripts in the layout need nonces first.
- **The image optimizer is off** (`images.unoptimized: true`). Every image
  already rendered `unoptimized`; the config flag is what removes the
  `/_next/image` route, which would otherwise fetch and decode any same-origin
  path — uploaded files included — through `sharp`.
- **An upload is what its extension says, from a short list**
  (`lib/upload-types.ts`). The browser's `file.type` is never stored or
  served. Reader formats and plain media are shown inline; documents are
  downloads; anything not on the list is an opaque download with `nosniff`
  and `sandbox`, whatever was recorded about it. SVG is not an image here.
  Objects are named `files/<id>.<ext>` and nothing of the client's name
  survives.
- **Scheduled jobs fail closed** (`lib/cron-guard.ts`): a production
  deployment without `CRON_SECRET` answers 503 to every `/api/cron/*` call
  rather than running the job for whoever asks.
- **Push subscriptions go only to push services** (`lib/push-endpoint.ts`):
  `https:` to a known browser push host, at most eight per member. The server
  POSTs to every stored endpoint on every notification, so a URL a member
  chose would have made it POST wherever they liked.
- **Writes labelled cross-site by the browser are refused in the proxy**
  (`lib/cross-site.ts`), as a second layer behind the session cookie's
  `SameSite=Lax`. Callers with no `Sec-Fetch-Site` header — Auth0's
  registration check, a television, an API key — are unaffected.
- **View counts throttle on the server** (`lib/view-key.ts`): an HMAC of the
  caller's address, never the address, kept for a day. A cookie alone was
  the throttle before, and a script doesn't send one.
- **Webhook URLs must be public** (`lib/public-url.ts`): loopback, private,
  link-local and bare names are refused when saved.
- **Rota names are for members** (`lib/schedules/visibility.ts`): the
  schedules and their dates are public, the people on them need a sign-in,
  and a signed-out reader is handed events with nobody on them rather than
  names to hide.
- **Only a site admin may take the Admin role away** (`lib/user-admin.ts`),
  not only grant it. `manage_users` can be granted through a permission group
  by anybody holding `manage_permissions` — to themselves included — so a rule
  that guarded promotion and left demotion, suspension and deletion open was a
  way for one staff member to remove every administrator and be the only one
  left who could let people back in.
- Every member route answers through `errorResponse`, which maps validation
  and database errors to 400/404 and never echoes an upstream message.

## Technical notes

- **Bunny's Stream iframe embed does support postMessage control**, via
  Player.js (`play()`/`pause()`/`seek()`, and `play`/`pause`/`timeupdate`/
  `ended` events). Nothing in the app uses it yet — the items below still
  work the way they did before it was found.
- **Android pausing playback on minimize can't be fixed from outside the
  iframe.** The attempt: listen via Player.js for a pause while
  `document.hidden`, then call `play()` again. Tested on a real device —
  playback still stops. The likeliest cause is the browser refusing a
  `play()` that originates from a hidden document with no user activation,
  which is squarely what its autoplay policy blocks. It also fails
  silently, since Player.js's `play()` is a fire-and-forget postMessage and
  any rejection inside the iframe never reaches the parent page. Anything
  that could plausibly work has to own the media element rather than talk
  to someone else's iframe — i.e. play Bunny's MP4 (the signed URL the
  Downloads plugin already builds) through this app's own `<audio>`, which
  is how web audio players get background playback. That's a real
  architectural change and is still not guaranteed: the MP4 carries a video
  track, so the browser may treat it as video and suspend it anyway.
- **Watch progress** is a heartbeat-based approximation, not frame-accurate:
  progress is inferred from elapsed time while the page is open rather
  than a precise scrub position.
- **Up next autoplay** has the same shape: autoplay fires a timer based on
  the video's known duration rather than hooking a real "ended" event.
- **Chapters** too: clicking one reloads the iframe with a new `t=`
  start-time query param instead of calling Player.js's seek.
- **Sermon notes'** timestamp field is manually entered for the same
  reason (no live playback position read) — it's prefilled once from the
  heartbeat's elapsed-time approximation as a starting point to adjust from,
  not kept in sync afterward.
- **The heartbeat never un-marks a video as watched**: `/api/watch-progress`
  only ever sets `completed` to `true`, never back to `false` — a stray
  heartbeat reporting `false` (e.g. re-opening a finished video partway
  through) must not silently clear a completion that "Mark as watched" or an
  earlier heartbeat already recorded. Un-marking is only ever a deliberate
  action, via the mark-as-watched toggle or `/api/watch-progress/mark-watched`.
- **Trashing a category or series doesn't cascade to what's inside it**: its
  own row gets `deletedAt` set, but a child series/video/file keeps its
  existing `categoryId`/`seriesId` untouched — it just stops appearing
  anywhere the trashed parent would have listed it (the category/series
  browse tree), while still being directly reachable by its own URL. This is
  a deliberate scope trim for the first version of trash rather than full
  recursive soft-delete/restore.
- **View counts** are a simple per-page-load counter, not deduplicated or
  spam-resistant — a basic "how many hits" number, not analytics. Trending
  and the admin analytics dashboard use a separate timestamped view log for
  the same reason (recency-windowed counts need timestamps, the simple
  counter doesn't have any).
- **Playback speed** is handled by Bunny Stream's own player UI (the ⚙️
  settings icon) — there's nothing to build server-side since the iframe
  embed already exposes it.
- **Fuzzy search is a fallback, not the default path**: the exact/substring
  query runs first and, when it matches anything, nothing else happens — so
  the common case pays no extra query. Only when a pass comes back empty
  does the fuzzy path run, ranking candidates by Postgres trigram similarity
  (`similarity()`, via the `pg_trgm` extension and GIN indexes added in the
  `search_trigram_indexes` migration) rather than pulling rows into memory —
  this scales with the database, not with an in-memory row cap.
- **Closed captions live in Bunny, not here**: there's no local copy and no
  new `Video` column — the admin route reads and writes Bunny's captions
  API directly, so every render path picks up a new track for free, the
  same pattern the custom-thumbnail work uses. Bunny is the source of truth,
  which also means the captions panel reflects whatever is set there even if
  it was uploaded from the Bunny dashboard.
- **Daily digests need a scheduled job**: a member set to "Daily digest"
  never gets an inline push — each notification is queued as a
  `PendingNotification` row and only leaves the system when
  `/api/cron/notification-digest` runs (scheduled in `vercel.json`, daily).
  Without that cron running, digest users' notifications accumulate and are
  never delivered. The route is guarded by `CRON_SECRET` when that env var
  is set, so it can't be hit externally to mass-send pushes.
- **Rate limiting**: comments (5/minute), ratings, and likes/dislikes
  (20/minute each) are capped per logged-in user via a DB-backed count over
  a rolling window (`src/lib/rate-limit.ts`), returning 429 once exceeded.
  `/api/view-events` isn't covered by this — see its own cookie-based
  throttle below, kept separate since it's unauthenticated and specifically
  designed to avoid a DB read/write per view.
- **ViewEvent writes are throttled per browser per item** (`/api/view-events`,
  fired client-side by `ViewEventBeacon`) using a 30-minute cookie rather
  than a DB check: a cookie read is free, so a throttled repeat view costs
  zero database operations, instead of trading a write for a read (which
  wouldn't actually save anything, since reads are billed too on a
  Postgres free tier). The plain `viewCount` counter is unaffected and
  still increments on every view like before.
- **The PWA service worker** deliberately does not cache pages or API
  responses. This site's content is dynamic and often member-gated, so an
  aggressive offline cache would risk showing stale or wrong-audience
  content; it only caches its own static shell (manifest + icons) and
  handles push notifications.
- **Email notifications are a fetch to the Resend API** (`src/lib/email.ts`),
  the same pattern as `bunny.ts`/`webhooks.ts` talking to their own REST
  APIs — no SDK dependency. It's a no-op if `RESEND_API_KEY`/`EMAIL_FROM`
  aren't set, same as push's VAPID-keys-optional behavior. Unlike push,
  email always sends immediately: it isn't queued into `PendingNotification`
  for `DAILY` users, since that preference only governs push's timing.
- **The trigram GIN indexes have no `schema.prisma` representation** (raw
  SQL migration, not the Prisma DSL) — the next `prisma migrate dev` will
  read them as drift and propose dropping them. Strip any such
  `DROP INDEX ..._trgm_idx` statements from a freshly generated migration
  before applying it (see the `home_rows_comment_moderation_email`
  migration for an example of this already happening once).

## Tests & CI

`npm test` runs a vitest suite (`src/lib/*.test.ts`) over the logic that
would fail quietly rather than loudly — access and capability checks,
plugin override precedence, sequential unlock, list reordering, fuzzy
matching, share-link sharing rules and link validity, download inheritance
and audience/platform rules, and device-settings parsing. Prisma is mocked, so the suite needs no database.

GitHub Actions runs the type check, lint, that suite, and
`prisma validate` / `prisma format --check` on every pull request and every
push to `main` (`.github/workflows/ci.yml`). The schema check is why an
unformatted `schema.prisma` fails CI — run `npx prisma format` before
committing schema edits.
