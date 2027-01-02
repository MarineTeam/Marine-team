import { prisma } from "@/lib/db";

export const PLUGIN_META = [
  { slug: "favorites", name: "Favorites", description: "Lets members bookmark series and videos to a My Favorites page." },
  { slug: "comments", name: "Comments", description: "Lets members discuss a series or video underneath it." },
  { slug: "related-content", name: "Related content", description: "Shows \"More like this\" / \"You might also like\" rows." },
  { slug: "ratings", name: "Ratings", description: "Lets members leave a 1-5 star rating on a series or video." },
  { slug: "watch-later", name: "Watch later", description: "Lets members queue a series or video to a Watch Later page, separate from Favorites." },
  { slug: "notifications", name: "Notifications", description: "Sends a web push notification to subscribed members when new content is published." },
  { slug: "view-counts", name: "View counts", description: "Shows a play/view counter on series and video pages." },
  { slug: "social-share", name: "Social share", description: "Shows copy-link and share-to buttons on series and video pages." },
  { slug: "announcements", name: "Announcements", description: "Shows a dismissible site-wide banner message." },
  { slug: "subscriptions", name: "Subscriptions", description: "Lets members follow a series or category and get notified when it publishes new content." },
  { slug: "playlists", name: "Playlists", description: "Lets members build their own ordered video playlists." },
  { slug: "likes-dislikes", name: "Likes / dislikes", description: "Lets members like or dislike a series or video." },
  { slug: "up-next", name: "Up next", description: "Shows an \"Up next\" panel with the next video in a series, with an autoplay option." },
  { slug: "watch-history", name: "Watch history", description: "Shows a \"Recently Played\" page and nav tab of everything a member has watched." },
  { slug: "profiles", name: "Profiles", description: "Lets members set a display name shown instead of their Auth0 name in comments and the navbar." },
  { slug: "chapters", name: "Chapters", description: "Shows a jump-to-section chapter list under a video, admin-managed per video." },
  { slug: "transcripts", name: "Transcripts", description: "Shows a collapsible full-text transcript under a video and includes it in search results." },
  { slug: "recommendations", name: "Recommendations", description: "Shows a personalized \"Because you watched\" row on the homepage, based on the member's most recent watch." },
  { slug: "webhooks", name: "Webhooks", description: "Posts a JSON payload to admin-configured URLs whenever a series or video is published." },
  { slug: "live-streaming", name: "Live streaming", description: "Shows a \"Live now\" banner and /live page for admin-scheduled live streams, with a push notification when one goes live." },
  { slug: "sermon-notes", name: "Sermon notes", description: "Lets members keep their own timestamped notes on a video, exportable as a text file." },
  { slug: "share-links", name: "Share links", description: "Lets members create revocable share links to a series or video, public or emailed to specific people." },
  { slug: "downloads", name: "Downloads", description: "Lets members download videos to their device for offline viewing, with per-category/series/video control at /admin/downloads." },
  { slug: "service-plans", name: "Service plans", description: "Lets staff publish the running order of hymns for a service, which members open as one list at /services." },
  { slug: "book-reader", name: "Book reader", description: "Opens PDF and EPUB files in an in-app reader with contents, search, highlights and read-aloud, instead of only offering them as downloads." },
  { slug: "schedules", name: "Schedules", description: "Rotas anyone can read at /calendar — fed from a Google Sheet or managed here. Names rather than accounts, for the people who never log in." },
  { slug: "events", name: "Events", description: "Published events at /events with sign-up: capacity, a waiting list that moves when somebody drops out, and guests." },
  { slug: "tv", name: "Television", description: "A remote-friendly /tv screen, a catalogue feed a Roku channel can be built from, and sign-in by a code on the screen so nobody types a password with a remote." },
  { slug: "groups", name: "Small groups", description: "A directory of home groups at /groups, with join requests a leader answers. The address is given only to people in the group." },
  { slug: "prayer", name: "Prayer wall", description: "A moderated wall of prayer requests at /prayer, with an anonymous option and an \"I prayed for this\" count. Nothing appears until it is let through." },
  { slug: "forms", name: "Forms", description: "Connect cards and sign-up forms built here rather than in code, filled in at /forms, with the responses kept and exportable." },
  { slug: "households", name: "Households", description: "Family records: who lives with whom, birthdays and anniversaries, and the address the office keeps. What check-in and giving statements are both built on." },
  { slug: "checkin", name: "Children's check-in", description: "Signs children into a room and releases them only to an adult of their own household, against a code printed at check-in." },
  // Off until somebody switches it on: it sends texts, which cost money, and
  // the church should decide where the code screen goes first.
  {
    slug: "checkin-calls",
    name: "Calling a parent",
    description: "A room leader calls a child's grown-ups from the check-in register — a notification now, and a text if they gave a number — with the pickup code on a screen in church as well. Needs Children's check-in.",
    defaultEnabled: false,
  },
  // Off until somebody switches it on: it needs a tablet and a label printer
  // by the door, and the rooms set up in check-in first.
  {
    slug: "checkin-kiosk",
    name: "Self check-in at the door",
    description: "Families check their children in on a tablet by the door, with a QR code or their phone number, and a label printer prints a name label for each child and a collection slip with the same code. Needs Children's check-in.",
    defaultEnabled: false,
  },
  { slug: "giving", name: "Giving", description: "Records gifts from a hosted payment page — no card number ever reaches this app — with funds, a reconciliation view and per-household statements." },
  { slug: "follow-ups", name: "Follow-ups", description: "Turns a connect card, a first-time sign-up or a member who has gone quiet into a job with somebody's name and a date on it." },
  { slug: "resources", name: "Rooms and resources", description: "Books the hall, the minibus and the projector against an event, and refuses a double booking at the moment of saving." },
  { slug: "sms-inbox", name: "Text replies", description: "Takes replies to the texts this app sends and threads them by number, so an answer to a broadcast lands somewhere a person will read it." },
  { slug: "safeguarding", name: "Safeguarding", description: "Records that somebody saw a volunteer's clearance and until when — never the certificate itself — and refuses to put an uncleared person on a team that requires one." },
  { slug: "attendance", name: "Attendance", description: "A headcount per gathering, taken by a steward rather than inferred from sign-ins, and the church-life dashboard built on it — the denominator every other number needs." },
  { slug: "membership", name: "Membership roll", description: "Who is on the roll and who was on it on any past date, kept as a log of joinings and leavings rather than a flag — because what a return asks is who was a member on 31 December." },
  // Off until somebody switches it on: see `defaultEnabled` below.
  {
    slug: "news",
    name: "News",
    description: "Posts at /news with a date, a byline and a picture — scheduled if you like, members-only if they need to be, with a feed for anyone who reads by RSS.",
    defaultEnabled: false,
  },
  // On from the start, unlike News: it shows nobody an empty page, and its
  // queue surfaces on the admin overview where somebody already looks.
  { slug: "feedback", name: "Tell us", description: "Lets anyone report a problem or suggest an idea at /feedback — with the error's details attached when something breaks — and tells them what happened once it's dealt with." },
  // Off until somebody switches it on: it writes to every member, every week,
  // and that should be somebody's decision rather than a deploy's.
  {
    slug: "weekly-email",
    name: "Weekly email",
    description: "\"This week at …\" — the week's news, what's coming up, new sermons and each member's own rota, emailed on the day you choose.",
    defaultEnabled: false,
  },
  // Off until somebody switches it on, like News: it puts a link in the menu,
  // and a link to a page with no plans on it is worse than no link.
  {
    slug: "reading-plans",
    name: "Reading plans",
    description: "Daily Bible reading plans at /plans — alongside a sermon series if you like — that members start, tick off at their own pace and get a morning nudge for.",
    defaultEnabled: false,
  },
  // Off until somebody switches it on: it sends questions and passages of
  // transcripts to a model, which a church should decide to do, and every
  // fresh search costs a little. Needs ANTHROPIC_API_KEY and Transcripts.
  {
    slug: "meaning-search",
    name: "Search by meaning",
    description: "Finds the moments in sermons that speak to a question — \"what do I do with worry\" finding the sermon that says \"anxious\" — and shows the preacher's own words, never an answer written for them. Needs the Transcripts plugin and ANTHROPIC_API_KEY.",
    defaultEnabled: false,
  },
  // Off until switched on: each fresh question costs the church a call to the
  // model, and an answer in the church's name is a decision for the church.
  {
    slug: "ask-sermons",
    name: "Ask the sermons",
    description: "A member asks a question — \"what has our church taught about anxiety?\" — and gets a short answer drawn only from the church's own sermons, with each point linked to the moment it was said. Every citation is checked against the transcript; an answer that cites nothing isn't shown. Needs the Transcripts plugin and ANTHROPIC_API_KEY.",
    defaultEnabled: false,
  },
  // Off until switched on, like reading plans: a menu link to an empty page is
  // worse than no link.
  {
    slug: "signups",
    name: "Sign-up sheets",
    description: "Slots with places that members put their names against — bring a dessert, set up chairs — and meal trains for a family going through something, with the address shown only to whoever is bringing food.",
    defaultEnabled: false,
  },
  // Off until switched on, like search by meaning: it sends transcripts to an
  // outside service, which is a church's decision to make on purpose.
  {
    slug: "sermon-drafts",
    name: "Sermon drafts",
    description: "Drafts a summary, chapters and small-group questions from a sermon's transcript with Claude, for somebody to check and apply — quotes are checked against the transcript, and nothing reaches members until a person applies it. Needs ANTHROPIC_API_KEY.",
    defaultEnabled: false,
  },
  // Off until switched on: it raises follow-ups by itself, and a path is worth
  // agreeing as a church before the app starts walking people along it.
  {
    slug: "next-steps",
    name: "Next steps for newcomers",
    description: "A path for newcomers — a lunch, a small group, serving, membership — that ticks itself off from what the app already knows, raises a follow-up when somebody stalls, and shows how far people get.",
    defaultEnabled: false,
  },
  // Off until switched on: a church needs its membership roll kept here before
  // the app can say who may vote, and a constitution's rules set up.
  {
    slug: "meetings",
    name: "Members' meetings",
    description: "Notice to everybody on the membership roll, the agenda and papers, apologies and proxies, the quorum, secret ballots alongside hands in the room, results and minutes.",
    defaultEnabled: false,
  },
  // Off until switched on, and useless until somebody has been named to
  // receive concerns at /admin/concerns.
  {
    slug: "safeguarding-concerns",
    name: "Raising a concern",
    description: "Any member can raise a worry about a child or an adult with the safeguarding leads the church names. Only those leads can read it — not admins — and each concern keeps its own record of what was done.",
    defaultEnabled: false,
  },
  // Off until switched on: a church without youth trips shouldn't have a
  // page inviting sign-ups.
  {
    slug: "trips",
    name: "Youth trips and weekends away",
    description: "Sign-up for trips with parental consent and medical details that are deleted after the trip, payment in instalments, leader ratios worked out from safeguarding checks, a headcount that works with no signal, and an emergency contact sheet.",
    defaultEnabled: false,
  },
  // Off until switched on, and it needs Rooms and resources: that's where
  // the rooms are, and what stops a hire landing on top of choir practice.
  {
    slug: "hall-hire",
    name: "Hiring out the hall",
    description: "A public page showing when rooms are free — without saying who has them — and a form for outside groups to ask. Prices with a community rate, deposits, invoices into the accounts, the hire agreement, regular hirers and who holds the keys.",
    defaultEnabled: false,
  },
  // Off until switched on: a church that doesn't want enquiries online
  // shouldn't have a form inviting them.
  {
    slug: "occasions",
    name: "Baptisms, weddings and funerals",
    description: "An enquiry form for baptisms, weddings and funerals, and everything after it: booking the date, the minister and the church, preparation, fees into the accounts, and the church's own registers with certificates.",
    defaultEnabled: false,
  },
  // Off until switched on, and then only for the care team: the list names
  // people who are ill or grieving, so it's in nobody else's menu at all.
  {
    slug: "pastoral-care",
    name: "Pastoral care list",
    description: "Who is in hospital, housebound or bereaved, with a visiting rota, home communion and reminders after a death. The care team sees who needs a visit; only the pastoral leads see why.",
    defaultEnabled: false,
  },
  // Off until somebody switches it on: a church with no courses shouldn't
  // have an empty page in everybody's menu.
  {
    slug: "courses",
    name: "Courses",
    description: "Courses that run over several sessions — Alpha, a membership class, marriage preparation — with sign-up, materials for the people on them, a register each week, and who finished.",
    defaultEnabled: false,
  },
  // Off until somebody switches it on: it puts members in each other's cars,
  // and the church should decide its areas and its clearance rule first.
  {
    slug: "lifts",
    name: "Lifts to church",
    description: "Members offer seats or ask for a lift by area; a pickup and a number are shown only once both have said yes, and a child or an adult who needs care rides only with a driver whose safeguarding clearance is current.",
    defaultEnabled: false,
  },
  // Off until somebody switches it on: it takes people's money, and needs a
  // payment account set up before it can do that.
  {
    slug: "paid-events",
    name: "Paid events",
    description: "A price on an event: places are held while people pay on the payment processor's own page, lapse if they don't, and are refunded from the organiser's list — kept apart from giving.",
    defaultEnabled: false,
  },
  { slug: "expenses", name: "Money out", description: "What the church spends, against a budget — with reimbursements nobody can approve for themselves, and approved kept separate from paid." },
] as const;

export type PluginSlug = (typeof PLUGIN_META)[number]["slug"];

/**
 * Whether a plugin is on before anybody has said either way.
 *
 * On, for nearly all of them — the original behaviour, and right for a feature
 * that changes nothing until it is used. Off for one whose switch-on shows a
 * visitor something before any content exists: News puts a link in everyone's
 * menu, and a link to an empty page is worse than no link. Its row is also
 * inserted disabled by the migration that adds it; this covers a database
 * built some other way, and a row somebody deleted.
 */
export function defaultEnabledOf(meta: (typeof PLUGIN_META)[number]): boolean {
  return "defaultEnabled" in meta ? meta.defaultEnabled : true;
}

/** Creates any missing known plugin rows (at their default), so admin pages always have something to show. */
export async function ensurePluginsSeeded(): Promise<void> {
  await Promise.all(
    PLUGIN_META.map((meta) =>
      prisma.plugin.upsert({
        where: { slug: meta.slug },
        create: { slug: meta.slug, name: meta.name, description: meta.description, enabled: defaultEnabledOf(meta) },
        update: {},
      }),
    ),
  );
}

/**
 * Every plugin's enabled state for a given category context, in a fixed 2-3
 * queries total regardless of how many plugin slugs are checked or how deep
 * the category tree is: the `Plugin`, `Category`, and `PluginCategoryOverride`
 * tables are each small (tens of rows on a real site, not millions), so
 * fetching each in full and resolving the category chain + override
 * precedence in memory beats querying per-plugin. A page that used to call
 * `isPluginEnabled()` once per plugin — each doing its own plugin lookup,
 * category-chain walk (1 query per level), and override lookup — now does
 * this once for all of them. `isPluginEnabled` below is a thin wrapper
 * around this for call sites that only need one flag.
 */
export async function getPluginStates(categoryId?: string | null): Promise<Record<PluginSlug, boolean>> {
  const [plugins, overrides, categories] = await Promise.all([
    prisma.plugin.findMany(),
    prisma.pluginCategoryOverride.findMany(),
    categoryId ? prisma.category.findMany({ select: { id: true, parentId: true } }) : Promise.resolve([]),
  ]);

  const chain: string[] = [];
  if (categoryId) {
    const parentById = new Map(categories.map((c) => [c.id, c.parentId]));
    let currentId: string | null = categoryId;
    while (currentId) {
      chain.push(currentId);
      currentId = parentById.get(currentId) ?? null;
    }
  }

  const overridesByPlugin = new Map<string, Map<string, boolean>>();
  for (const o of overrides) {
    if (!overridesByPlugin.has(o.pluginId)) overridesByPlugin.set(o.pluginId, new Map());
    overridesByPlugin.get(o.pluginId)!.set(o.categoryId, o.enabled);
  }

  const pluginBySlug = new Map(plugins.map((p) => [p.slug, p]));
  const result = {} as Record<PluginSlug, boolean>;
  for (const meta of PLUGIN_META) {
    const plugin = pluginBySlug.get(meta.slug);
    if (!plugin) {
      // Fails open, matching pre-plugin-system behaviour — except for a plugin
      // that is meant to start switched off.
      result[meta.slug] = defaultEnabledOf(meta);
      continue;
    }
    let enabled = plugin.enabled;
    const overrideMap = overridesByPlugin.get(plugin.id);
    if (overrideMap) {
      for (const id of chain) {
        const match = overrideMap.get(id);
        if (match !== undefined) {
          enabled = match;
          break;
        }
      }
    }
    result[meta.slug] = enabled;
  }
  return result;
}

/**
 * Whether a single plugin is enabled for the given category context. For a
 * call site that only needs one flag; if you need several, call
 * getPluginStates() once instead — this still does the full 2-3 query
 * resolution under the hood.
 */
export async function isPluginEnabled(slug: PluginSlug, categoryId?: string | null): Promise<boolean> {
  const states = await getPluginStates(categoryId);
  return states[slug];
}
