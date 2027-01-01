import { z } from "zod";
import { escapeHtml, paragraphsHtml } from "@/lib/email-html";

/**
 * "This week at …": the rules, apart from the database and the mail provider.
 *
 * Everything in the app reaches people who open the app. This reaches the
 * ones who never will — which in most congregations is most of them — with
 * the week's news, what's coming up, what was preached, and, for each person,
 * what they are down to do.
 *
 * Three decisions live here:
 *
 *  - **When.** On the chosen weekday, once. The day it goes out names the
 *    week (`weekOf`), and a unique index on it is what stops a retried job
 *    sending twice.
 *  - **Whether.** A week with nothing in it sends nothing: an email that is
 *    sometimes empty teaches people to stop opening it. A person with nothing
 *    of their own and a church with nothing to say is skipped, not sent a
 *    shell.
 *  - **What.** The shared part is frozen when the week's email is put
 *    together, so a send that runs into the next day tells everybody the same
 *    thing; each copy then adds that person's rota. Everything typed by
 *    anybody is escaped on the way into the HTML.
 */

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const DAY = 86_400_000;

export const digestItemSchema = z.object({
  title: z.string(),
  detail: z.string().nullable(),
  url: z.string(),
});
export const digestSchema = z.object({
  intro: z.string().nullable(),
  news: z.array(digestItemSchema),
  events: z.array(digestItemSchema),
  sermons: z.array(digestItemSchema),
});

export type DigestItem = z.infer<typeof digestItemSchema>;
/** What every copy of one week's email shares. */
export type Digest = z.infer<typeof digestSchema>;

/** One thing a person is down to do this week. */
export type RotaLine = { when: string; what: string; url: string | null };

/** Whether today is the day it goes out. In UTC, as the scheduled job runs. */
export function isSendDay(now: Date, weekday: number): boolean {
  return now.getUTCDay() === weekday;
}

/** The calendar day a send belongs to — midnight UTC — which names the week. */
export function weekOf(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * The fortnight a week's email looks at: the seven days just gone, for what
 * was published, and the seven to come, for what's on and who's on.
 */
export function windowAround(now: Date): { since: Date; until: Date } {
  return { since: new Date(now.getTime() - 7 * DAY), until: new Date(now.getTime() + 7 * DAY) };
}

/** Whether the church has anything to say this week. */
export function hasChurchNews(digest: Digest): boolean {
  return digest.news.length + digest.events.length + digest.sermons.length > 0;
}

/** Whether this copy is worth sending: the church has something to say, or this person has something to do. */
export function worthSending(digest: Digest, rota: readonly RotaLine[]): boolean {
  return hasChurchNews(digest) || rota.length > 0;
}

/** A frozen digest read back from the database, or null if it isn't one. */
export function parseDigest(value: unknown): Digest | null {
  const parsed = digestSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The headers that let a mail app offer "Unsubscribe" itself, in one click (RFC 8058). */
export function unsubscribeHeaders(oneClickUrl: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${oneClickUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

type RenderInput = {
  churchName: string;
  /** Absolute origin the links are made from, e.g. https://stmarys.example. */
  baseUrl: string;
  digest: Digest;
  rota: readonly RotaLine[];
  /** The page that asks before turning the weekly email off — never a link that does it on GET. */
  unsubscribeUrl: string;
};

const absolute = (baseUrl: string, url: string) => (url.startsWith("/") ? `${baseUrl}${url}` : url);

const STYLE = {
  body: "margin:0;padding:0;background:#f4f5f7;",
  wrap: "max-width:560px;margin:0 auto;padding:24px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2328;",
  card: "background:#ffffff;border-radius:12px;padding:24px;",
  h1: "margin:0 0 4px;font-size:22px;line-height:1.3;",
  lede: "margin:0 0 8px;color:#57606a;font-size:15px;line-height:1.5;",
  h2: "margin:24px 0 8px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6e7781;",
  item: "margin:0 0 12px;font-size:15px;line-height:1.45;",
  link: "color:#0969da;font-weight:600;text-decoration:none;",
  detail: "color:#57606a;",
  mine: "margin:0 0 6px;padding:10px 12px;background:#fff8e5;border-radius:8px;font-size:15px;line-height:1.45;",
  foot: "margin:16px 0 0;color:#6e7781;font-size:12px;line-height:1.5;text-align:center;",
} as const;

function itemsHtml(baseUrl: string, items: readonly DigestItem[]): string {
  return items
    .map(
      (item) =>
        `<p style="${STYLE.item}"><a href="${escapeHtml(absolute(baseUrl, item.url))}" style="${STYLE.link}">${escapeHtml(item.title)}</a>` +
        (item.detail ? `<br><span style="${STYLE.detail}">${escapeHtml(item.detail)}</span>` : "") +
        "</p>",
    )
    .join("\n");
}

function itemsText(baseUrl: string, items: readonly DigestItem[]): string {
  return items
    .map((item) => [`- ${item.title}`, item.detail ? `  ${item.detail}` : null, `  ${absolute(baseUrl, item.url)}`].filter(Boolean).join("\n"))
    .join("\n");
}

/**
 * One person's copy of the week's email, as HTML and as plain text.
 *
 * Their own rota comes first, because it is the one part that is about them.
 * Sections with nothing in them are left out rather than printed empty.
 */
export function renderWeeklyEmail(input: RenderInput): { subject: string; html: string; text: string } {
  const { churchName, baseUrl, digest, rota, unsubscribeUrl } = input;
  const subject = `This week at ${churchName}`;

  const sections: { heading: string; html: string; text: string }[] = [];
  if (rota.length > 0) {
    sections.push({
      heading: "You're on",
      html: rota
        .map(
          (line) =>
            `<p style="${STYLE.mine}"><strong>${escapeHtml(line.when)}</strong> — ` +
            (line.url
              ? `<a href="${escapeHtml(absolute(baseUrl, line.url))}" style="${STYLE.link}">${escapeHtml(line.what)}</a>`
              : escapeHtml(line.what)) +
            "</p>",
        )
        .join("\n"),
      text: rota.map((line) => `- ${line.when}: ${line.what}`).join("\n"),
    });
  }
  if (digest.news.length > 0) {
    sections.push({ heading: "News", html: itemsHtml(baseUrl, digest.news), text: itemsText(baseUrl, digest.news) });
  }
  if (digest.events.length > 0) {
    sections.push({ heading: "Coming up", html: itemsHtml(baseUrl, digest.events), text: itemsText(baseUrl, digest.events) });
  }
  if (digest.sermons.length > 0) {
    sections.push({ heading: "New to watch", html: itemsHtml(baseUrl, digest.sermons), text: itemsText(baseUrl, digest.sermons) });
  }

  const intro = digest.intro?.trim() ? paragraphsHtml(digest.intro, STYLE.lede) : "";
  const footer =
    `You get this because you're a member at ${escapeHtml(churchName)}. ` +
    `<a href="${escapeHtml(unsubscribeUrl)}" style="color:#6e7781;">Stop the weekly email</a>`;

  const html = [
    "<!doctype html>",
    '<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>',
    `<body style="${STYLE.body}"><div style="${STYLE.wrap}"><div style="${STYLE.card}">`,
    `<h1 style="${STYLE.h1}">${escapeHtml(subject)}</h1>`,
    intro,
    ...sections.map((section) => `<h2 style="${STYLE.h2}">${escapeHtml(section.heading)}</h2>\n${section.html}`),
    `</div><p style="${STYLE.foot}">${footer}</p></div></body></html>`,
  ]
    .filter(Boolean)
    .join("\n");

  const text = [
    subject,
    digest.intro?.trim() || null,
    ...sections.map((section) => `${section.heading.toUpperCase()}\n${section.text}`),
    `You get this because you're a member at ${churchName}.\nStop the weekly email: ${unsubscribeUrl}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  return { subject, html, text };
}

/** A date as a line in the email: "Sunday 14 December". */
export function emailDay(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

/** The hour and minute (UTC) the scheduled job runs — see vercel.json. */
export const SEND_TIME_UTC = { hour: 6, minute: 30 } as const;

/**
 * When the next one goes out: the chosen weekday at the job's time — today,
 * if that hasn't passed yet and this week's hasn't been sent.
 */
export function nextSendAt(now: Date, weekday: number, sentThisWeek = false): Date {
  const today = weekOf(now);
  const todayRun = new Date(today.getTime() + (SEND_TIME_UTC.hour * 60 + SEND_TIME_UTC.minute) * 60_000);
  let days = (weekday - now.getUTCDay() + 7) % 7;
  if (days === 0 && (sentThisWeek || now.getTime() > todayRun.getTime())) days = 7;
  return new Date(todayRun.getTime() + days * 86_400_000);
}
