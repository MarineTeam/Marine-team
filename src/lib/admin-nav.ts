/**
 * The admin's sections, in one place.
 *
 * This used to be two hand-maintained arrays in admin/layout.tsx — a flat list
 * of everything for admins, and a separate one rebuilt from scratch for staff
 * with capabilities. Two lists of the same thing drift: they had already
 * disagreed on where Access attempts and Query Monitor belonged, and any new
 * screen had to be remembered twice.
 *
 * One list now, each entry carrying the rule for who sees it, grouped so
 * twenty-four links read as five short sections instead of one long scroll.
 */

import { isActivePath } from "./active-path";

/** The overview, and the prefix every other admin href sits under. */
export const ADMIN_ROOT = "/admin";

export type AdminAccess = {
  /** Admins see everything; the per-link rules below are for everyone else. */
  isAdmin: boolean;
  canManageUsers: boolean;
  canManagePermissions: boolean;
  canManagePlugins: boolean;
  canViewAuditLog: boolean;
  canManageApiKeys: boolean;
  canViewAnalytics: boolean;
  canManageVideosSiteWide: boolean;
  canManageFiles: boolean;
  canModerateComments: boolean;
  canShareContent: boolean;
  /** The diary, the sign-up sheets and the group list — one job, one grant. */
  canManageEvents: boolean;
  /** Pastoral rather than administrative, so deliberately its own grant. */
  canModeratePrayer: boolean;
  /** Speaking for the church in public — its own decision, see capabilities.ts. */
  canManageNews: boolean;
  /** Daily reading plans — its own grant, see capabilities.ts. */
  canManageReadingPlans: boolean;
  /** Sign-up sheets and meal trains — its own grant, see capabilities.ts. */
  canManageSignups: boolean;
  /** Members' meetings — its own grant, see capabilities.ts. */
  canRunMeetings: boolean;
  /** Courses — its own grant, see capabilities.ts. */
  canRunCourses: boolean;
  /** Baptisms, weddings and funerals — its own grant, see capabilities.ts. */
  canArrangeOccasions: boolean;
  /** Hiring out the hall — its own grant, see capabilities.ts. */
  canManageHire: boolean;
  /** Youth trips — its own grant, see capabilities.ts. */
  canRunTrips: boolean;
  /** Anyone who can manage something that lands in the trash can empty it. */
  canSeeTrash: boolean;
  /** The family records — households, birthdays, and the follow-up list. */
  canManagePeople: boolean;
  /** The check-in desk, and nothing else. The narrowest grant there is. */
  canRunCheckin: boolean;
  /** Money, which is its own decision — see capabilities.ts. */
  canManageGiving: boolean;
};

type AdminLink = {
  href: string;
  label: string;
  /**
   * Whether a non-admin staff member sees this. `() => true` means every staff
   * member does; `() => false` means it stays admin-only.
   */
  visible: (access: AdminAccess) => boolean;
};

export type AdminGroup = { label: string | null; links: AdminLink[] };

/** What the nav renders once the rules above have been resolved. */
export type ResolvedAdminGroup = { label: string | null; links: { href: string; label: string }[] };

const always = () => true;
const adminOnly = () => false;

export const ADMIN_GROUPS: AdminGroup[] = [
  {
    label: null,
    links: [
      // /admin redirects a non-admin to /admin/series, so offering it to them
      // would be a link straight to a bounce.
      { href: ADMIN_ROOT, label: "Overview", visible: adminOnly },
    ],
  },
  {
    label: "Library",
    links: [
      { href: "/admin/categories", label: "Categories", visible: adminOnly },
      { href: "/admin/series", label: "Series", visible: always },
      { href: "/admin/videos", label: "Videos", visible: always },
      { href: "/admin/speakers", label: "Speakers", visible: (a) => a.canManageVideosSiteWide },
      { href: "/admin/live", label: "Live streaming", visible: (a) => a.canManageVideosSiteWide },
      // Same gate as videos: an imported video is a video, and whoever may
      // manage those may decide where they come from.
      { href: "/admin/video-feeds", label: "Import from YouTube", visible: (a) => a.canManageVideosSiteWide },
      // Site-wide only, like transcription: it sends a sermon to an outside service.
      { href: "/admin/sermon-drafts", label: "Sermon drafts", visible: (a) => a.canManageVideosSiteWide },
      { href: "/admin/files", label: "Files", visible: always },
      // A plan is a list of files, so whoever may arrange the library may
      // arrange a service — see the services API for why that's the gate.
      { href: "/admin/services", label: "Services", visible: (a) => a.canManageFiles },
      // The people who serve at those services — same gate, since whoever
      // arranges a service arranges who is at it.
      { href: "/admin/teams", label: "Teams", visible: (a) => a.canManageFiles },
      // The other kind of rota: names on a spreadsheet, read by people with
      // no account. Same gate — it is the same job.
      { href: "/admin/schedules", label: "Schedules", visible: (a) => a.canManageFiles },
    ],
  },
  {
    label: "Church life",
    links: [
      // First in the group because it is what a visitor sees first: the news
      // is the church talking, and the rest of this group is the church
      // organising itself. Its own grant — whoever writes the newsletter.
      { href: "/admin/news", label: "News", visible: (a) => a.canManageNews },
      { href: "/admin/reading-plans", label: "Reading plans", visible: (a) => a.canManageReadingPlans },
      { href: "/admin/signups", label: "Sign-up sheets", visible: (a) => a.canManageSignups },
      // A different job from the media library, and a different gate: a
      // registration list carries names and phone numbers that /admin/videos
      // never does.
      { href: "/admin/events", label: "Events", visible: (a) => a.canManageEvents },
      { href: "/admin/forms", label: "Forms", visible: (a) => a.canManageEvents },
      // Its own gate, not canManageEvents: approving a request somebody wrote
      // about their marriage is pastoral work, and often not the person who
      // books the hall.
      { href: "/admin/groups", label: "Small groups", visible: (a) => a.canManageEvents },
      { href: "/admin/prayer", label: "Prayer wall", visible: (a) => a.canModeratePrayer },
      // The hall, the minibus, the projector. Part of keeping the diary, so
      // the same gate: whoever publishes the event books the room for it.
      { href: "/admin/resources", label: "Rooms & resources", visible: (a) => a.canManageEvents },
      // Its own grant, and the narrowest one: a volunteer on the desk signs
      // children in and out and is shown nothing else.
      { href: "/admin/checkin", label: "Check-in", visible: (a) => a.canRunCheckin },
    ],
  },
  {
    label: "Moderation",
    links: [
      { href: "/admin/comments", label: "Comment moderation", visible: (a) => a.canModerateComments },
      { href: "/admin/share-links", label: "Share links", visible: (a) => a.canShareContent },
      { href: "/admin/trash", label: "Trash", visible: (a) => a.canSeeTrash },
      // Gated on manage_files to match the audit route: it reconciles the whole
      // library, so a partial view would mislead rather than help.
      { href: "/admin/media-check", label: "Media check", visible: (a) => a.canManageFiles },
    ],
  },
  {
    label: "People",
    links: [
      { href: "/admin/users", label: "Members & roles", visible: (a) => a.canManageUsers },
      // Writing to every member at once is closer to holding the membership
      // list than to booking the hall, so it sits with the list and shares
      // its grant.
      { href: "/admin/broadcasts", label: "Announcements", visible: (a) => a.canManageUsers },
      // Its weekly cousin: the same audience and the same grant, sent by itself.
      { href: "/admin/weekly-email", label: "Weekly email", visible: (a) => a.canManageUsers },
      { href: "/admin/authorized-emails", label: "Who can sign in", visible: (a) => a.canManageUsers },
      { href: "/admin/permissions", label: "Permissions", visible: (a) => a.canManagePermissions },
      { href: "/admin/access-attempts", label: "Access attempts", visible: (a) => a.canViewAuditLog },
      // The people behind the accounts — including everyone who has none.
      { href: "/admin/households", label: "Households", visible: (a) => a.canManagePeople },
      // The roll is the same sort of list as the household records and is kept
      // by the same person, so it shares their grant.
      { href: "/admin/membership", label: "Membership roll", visible: (a) => a.canManagePeople },
      // Walking newcomers along the church's path: pastoral work on the same
      // people list, so it shares the grant.
      { href: "/admin/next-steps", label: "Next steps", visible: (a) => a.canManagePeople },
      // The meetings the roll votes in, run by the secretary.
      { href: "/admin/meetings", label: "Members' meetings", visible: (a) => a.canRunMeetings },
      { href: "/admin/courses", label: "Courses", visible: (a) => a.canRunCourses },
      // The vicar's or the parish administrator's: from the enquiry to the register.
      { href: "/admin/occasions", label: "Baptisms, weddings, funerals", visible: (a) => a.canArrangeOccasions },
      // The bookings secretary's: outside groups, their money, and the keys.
      { href: "/admin/hire", label: "Hiring out the hall", visible: (a) => a.canManageHire },
      // The youth leader's: trips, consent, money and who's cleared to go.
      { href: "/admin/trips", label: "Youth trips", visible: (a) => a.canRunTrips },
      // Bringing those records in from elsewhere: people and the roll for
      // whoever keeps them, gifts for whoever keeps the money.
      { href: "/admin/import", label: "Import", visible: (a) => a.canManagePeople || a.canManageGiving },
      { href: "/admin/follow-ups", label: "Follow-ups", visible: (a) => a.canManagePeople },
      // Who reads safeguarding concerns — naming them, never reading them.
      { href: "/admin/concerns", label: "Safeguarding leads", visible: (a) => a.canManagePeople },
      // Same gate as the family records: who has been checked is kept by the
      // same person who keeps the household list, and by nobody else. In
      // particular not by whoever keeps the rota, who is told only yes or no.
      { href: "/admin/safeguarding", label: "Safeguarding", visible: (a) => a.canManagePeople },
      // The areas, and the clearance a driver needs for a child: the same hands as safeguarding.
      { href: "/admin/lifts", label: "Lifts to church", visible: (a) => a.canManagePeople },
      // Taking the count is keeping the diary: the person who knows which
      // services actually ran is the person who scheduled them.
      { href: "/admin/attendance", label: "Attendance", visible: (a) => a.canManageEvents || a.canViewAnalytics },
      // Replies to what /admin/broadcasts sends, so it sits beside it and
      // shares its grant.
      { href: "/admin/sms", label: "Text replies", visible: (a) => a.canManageUsers },
    ],
  },
  {
    label: "Giving",
    links: [
      { href: "/admin/giving", label: "Gifts", visible: (a) => a.canManageGiving },
      { href: "/admin/giving/funds", label: "Funds", visible: (a) => a.canManageGiving },
      { href: "/admin/giving/statements", label: "Statements", visible: (a) => a.canManageGiving },
      // Next to the statements rather than under reporting: it is the same
      // job, done for HMRC instead of for the donor.
      { href: "/admin/giving/gift-aid", label: "Gift Aid", visible: (a) => a.canManageGiving },
      { href: "/admin/giving/campaigns", label: "Campaigns", visible: (a) => a.canManageGiving },
      // Last in the group because it is the thing the others add up to.
      { href: "/admin/giving/accounts", label: "Receipts and payments", visible: (a) => a.canManageGiving },
      // The other half of the treasurer's job, behind the same grant: seeing
      // what came in and not what went out is a worse half-answer than either.
      { href: "/admin/expenses", label: "Money out", visible: (a) => a.canManageGiving },
    ],
  },
  {
    label: "Configuration",
    links: [
      { href: "/admin/branding", label: "Branding", visible: (a) => a.canManagePlugins },
      { href: "/admin/plugins", label: "Plugins", visible: (a) => a.canManagePlugins },
      { href: "/admin/home-rows", label: "Homepage", visible: (a) => a.canManagePlugins },
      { href: "/admin/downloads", label: "Downloads", visible: (a) => a.canManagePlugins },
      { href: "/admin/announcements", label: "Announcements", visible: (a) => a.canManagePlugins },
      { href: "/admin/webhooks", label: "Webhooks", visible: (a) => a.canManagePlugins },
      // With the other outward-facing integrations rather than under members:
      // a key is how another system reads this one, which is the same shelf
      // webhooks sit on.
      { href: "/admin/api-keys", label: "API keys", visible: (a) => a.canManageApiKeys },
      // When the church deletes people's data is a trustees' decision, so
      // admins only — not a grant to hand out with the diary.
      { href: "/admin/retention", label: "Data retention", visible: adminOnly },
    ],
  },
  {
    label: "Insight",
    links: [
      // Church life rather than content: how many people, not how many views.
      // First in the group because it is the one somebody opens on a Monday.
      { href: "/admin/dashboard", label: "Church life", visible: (a) => a.canViewAnalytics },
      { href: "/admin/analytics", label: "Analytics", visible: (a) => a.canViewAnalytics },
      // What people say is wrong with the site, or wish it did. Whoever
      // decides what the site does is who hears it.
      { href: "/admin/feedback", label: "Tell us", visible: (a) => a.canManagePlugins },
      { href: "/admin/audit", label: "Audit log", visible: (a) => a.canViewAuditLog },
      { href: "/admin/query-monitor", label: "Query Monitor", visible: (a) => a.canManagePlugins },
    ],
  },
];

/**
 * The groups this person may see, with empty groups dropped so no heading is
 * left standing over nothing.
 *
 * Note this decides what is *offered*, not what is permitted — every admin
 * route and API checks its own capability. Hiding a link nobody can use is a
 * courtesy; it is never the thing keeping anyone out.
 */
export function adminGroupsFor(access: AdminAccess): ResolvedAdminGroup[] {
  return ADMIN_GROUPS.map((group) => ({
    label: group.label,
    links: group.links
      .filter((link) => access.isAdmin || link.visible(access))
      .map(({ href, label }) => ({ href, label })),
  })).filter((group) => group.links.length > 0);
}

/**
 * Whether an admin link is the page being viewed.
 *
 * The overview matches only itself: every admin page sits under /admin, so a
 * prefix match there would light the overview up on all of them. Shared by the
 * rail and the label below, which have to agree about where you are.
 */
export function isAdminLinkActive(pathname: string, href: string): boolean {
  return isActivePath(pathname, href, href === ADMIN_ROOT);
}

/**
 * The label of the section currently open, for the collapsed nav on a phone —
 * which shows where you are instead of making you find it in a scroller.
 *
 * Longest matching href wins, so /admin/share-links doesn't resolve to the
 * /admin overview. A page no link claims — a new screen, or one hidden from
 * this person — falls back to "Admin" rather than borrowing another section's
 * name.
 */
export function currentAdminLabel(groups: ResolvedAdminGroup[], pathname: string): string {
  let best = "";
  let label = "Admin";
  for (const group of groups) {
    for (const link of group.links) {
      if (isAdminLinkActive(pathname, link.href) && link.href.length > best.length) {
        best = link.href;
        label = link.label;
      }
    }
  }
  return label;
}
