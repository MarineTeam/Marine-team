/** Fixed set of grantable capabilities, phpBB/WordPress-style. Custom permission groups pick a subset of these. */
export const CAPABILITIES = [
  { key: "manage_categories", label: "Manage categories", hint: "Create, reorder, and delete categories" },
  { key: "manage_series", label: "Manage series", hint: "Create, edit, and delete series" },
  { key: "manage_videos", label: "Manage videos", hint: "Upload, edit, and delete videos" },
  { key: "manage_files", label: "Manage files", hint: "Upload, edit, and delete files" },
  { key: "publish_content", label: "Publish content", hint: "Publish/unpublish, feature, and pin content" },
  { key: "moderate_comments", label: "Moderate comments", hint: "Delete or hide any comment, not just your own" },
  { key: "share_content", label: "Share restricted content", hint: "Create share links that grant access to member-only or restricted content" },
  { key: "manage_users", label: "Manage users", hint: "Grant access and change roles" },
  { key: "manage_permissions", label: "Manage permissions", hint: "Create groups and assign them to users" },
  { key: "manage_plugins", label: "Manage plugins", hint: "Enable or disable optional features" },
  // Church life: the diary, the sign-up sheets and the group list are one
  // job, usually one person's. Prayer is deliberately not in with them —
  // approving a request somebody wrote about their marriage is pastoral work,
  // and often not the person who books the hall.
  { key: "manage_events", label: "Manage events, forms and groups", hint: "Publish events and see who signed up, build forms, and keep the small-group list" },
  { key: "moderate_prayer", label: "Moderate the prayer wall", hint: "Approve, hide and mark answered the requests members post" },
  // Its own grant rather than riding on events or on publishing content: a
  // news post speaks for the church in public, under its name, and the person
  // trusted to do that — often whoever writes the newsletter — is a different
  // decision from whoever books the hall or uploads the sermon.
  { key: "manage_news", label: "Write news", hint: "Write, schedule and publish posts at /news, and notify members when one goes up" },
  // Its own grant, like news: a plan is the church telling people what to read
  // every day for a year, which is somebody's considered job — often whoever
  // preaches the series it goes with — rather than whoever uploads videos.
  { key: "manage_reading_plans", label: "Build reading plans", hint: "Write daily Bible reading plans and publish them at /plans" },
  // Its own grant: whoever organises the harvest supper or a family's meals
  // is rarely whoever books the hall, and a meal train carries an address.
  { key: "manage_signups", label: "Run sign-up sheets", hint: "Make sign-up sheets and meal trains at /signups, see who is doing what, and take names off" },
  // The church secretary's job: calling members' meetings, keeping the
  // register and counting votes. Not folded into manage_people — reading the
  // roll isn't the same decision as running the meeting that votes on things.
  { key: "run_meetings", label: "Run members' meetings", hint: "Call members' meetings, send the notice, keep the register, and open and close votes" },
  { key: "run_courses", label: "Run courses", hint: "Set up courses at /courses, take the register at each session, and mark who finished" },
  // The vicar's or the parish administrator's job, often neither the
  // treasurer's nor the diary keeper's: it carries names, dates of birth and
  // fees, and the registers are the church's permanent record.
  {
    key: "arrange_occasions",
    label: "Arrange baptisms, weddings and funerals",
    hint: "Answer enquiries, book the date, the minister and the church, record preparation and fees, and keep the registers",
  },
  // Whoever takes the bookings for the hall — often a caretaker or a
  // bookings secretary, not the treasurer: it carries outside groups'
  // contact details, invoices and who holds the keys.
  {
    key: "manage_hire",
    label: "Hire out rooms",
    hint: "Answer hire enquiries, set prices, confirm bookings, take deposits, raise invoices and keep track of the keys",
  },
  // Whoever organises the youth trips. It carries children's medical
  // details and their parents' payments, so it is site-wide only; the
  // leaders going on a trip see its register without it, once cleared.
  {
    key: "run_trips",
    label: "Run youth trips",
    hint: "Set up trips and weekends away, see every sign-up with its medical details and payments, choose the leaders and take the money",
  },
  // Pastoral care is two grants, not one, because the care team and the
  // minister need different things: a visitor needs to know who, where and
  // when; only the leads need to know why. And the lead grant is the one
  // capability an admin doesn't get by being an admin — see pastoral-query.
  { key: "pastoral_visiting", label: "Visit for the care team", hint: "See the care list — who needs a visit, where, and whose turn it is — and record visits" },
  {
    key: "lead_pastoral_care",
    label: "Lead pastoral care",
    hint: "Put people on the care list, set who visits, and read and write the private notes. Admins need this granted too",
  },
  { key: "view_audit_log", label: "View audit log", hint: "See the history of admin/editor actions" },
  // Its own capability rather than folded into managing users or plugins: a
  // key is standing machine access to the catalogue and, if the scope is
  // ticked, to people's names and phone numbers. Granting that is a different
  // decision from either of those, and it should have to be made on purpose.
  { key: "manage_api_keys", label: "Manage API keys", hint: "Create and revoke keys that let another system read this one" },
  { key: "view_analytics", label: "View analytics", hint: "See the views dashboard and trending content" },
  // Families, birth dates and who may collect whom. Deliberately not folded
  // into managing users: that grant is about accounts and access, this one is
  // about the people behind them, most of whom have no account at all.
  { key: "manage_people", label: "Manage households", hint: "Keep the family records, birthdays and follow-ups" },
  // The narrowest grant in the list, and on purpose: somebody running the
  // desk on a Sunday needs to check children in and out and nothing else.
  // It does not open the household list, and it is not implied by anything.
  { key: "run_checkin", label: "Run check-in", hint: "Work the check-in desk: sign children in, and release them to whoever may collect them" },
  // Money is its own decision, for the same reason an API key is: what a gift
  // record says about somebody is not something the diary's keeper should
  // acquire by being given the diary.
  { key: "manage_giving", label: "Manage giving", hint: "Set up funds, see gifts, and produce statements" },
] as const;

export type CapabilityKey = (typeof CAPABILITIES)[number]["key"];

export const CAPABILITY_KEYS: CapabilityKey[] = CAPABILITIES.map((c) => c.key);

/** Capabilities that only make sense as a site-wide grant, not scoped to a category/series. */
export const SITE_WIDE_ONLY_CAPABILITIES: CapabilityKey[] = [
  "manage_users",
  "manage_permissions",
  "manage_plugins",
  "view_audit_log",
  "view_analytics",
  "manage_api_keys",
  "manage_categories",
  "manage_events",
  "moderate_prayer",
  "manage_news",
  "manage_reading_plans",
  "manage_signups",
  "run_meetings",
  "run_courses",
  "arrange_occasions",
  "manage_hire",
  "run_trips",
  "pastoral_visiting",
  "lead_pastoral_care",
  "manage_people",
  "run_checkin",
  "manage_giving",
];
