/**
 * Sends a plain notification email via the Resend API (a single fetch POST,
 * matching how bunny.ts and webhooks.ts talk to their own REST APIs rather
 * than pulling in an SDK). Silently does nothing if RESEND_API_KEY or
 * EMAIL_FROM aren't set, so email is fully optional like Web Push's VAPID
 * keys — a church running without either still works.
 */
export async function sendEmail(to: string, subject: string, body: string, url?: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return;

  const escaped = body.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const link = url ? `${process.env.APP_BASE_URL ?? ""}${url}` : null;
  const html = `<p>${escaped}</p>${link ? `<p><a href="${link}">${link}</a></p>` : ""}`;

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, html }),
    });
  } catch {
    // Best-effort, matching notifySubscribers' fire-and-forget push sends.
  }
}

export class EmailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailError";
  }
}

/** Whether email can be sent at all on this site. */
export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/**
 * Sends one email and says whether it went — unlike `sendEmail` above, which
 * is fire-and-forget for notifications.
 *
 * For anything that keeps a record of who was sent what: a broadcast, the
 * weekly email. Those list each failure with the provider's reason, which
 * only works if a refusal from the provider (a bad address, a suspended
 * domain) is an error here rather than a silent success — and if a site with
 * no email set up says so rather than marking four hundred people "sent".
 */
export async function sendEmailMessage(message: {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new EmailError("Email isn't set up on this site.");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, ...message }),
  });
  if (!response.ok) {
    // The provider's own sentence, cut short: it is what says *why*.
    const detail = await response.text().catch(() => "");
    throw new EmailError(`The email provider refused it (${response.status}) ${detail}`.trim().slice(0, 280));
  }
}
