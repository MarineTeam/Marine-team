import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { FeedbackKind, FeedbackStatus } from "@prisma/client";
import { FeedbackForm } from "@/components/feedback-form";
import { getCurrentUser } from "@/lib/current-user";
import { redactPath } from "@/lib/feedback";
import { myFeedback } from "@/lib/feedback-query";
import type { Messages } from "@/lib/i18n/en";
import { currentMessages } from "@/lib/i18n/locale";
import { dateLocaleFor } from "@/lib/news";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tell us",
  robots: { index: false, follow: false },
};

/** A status in the reader's words, for the kind of report it is. */
function statusText(t: Messages["feedback"], kind: FeedbackKind, status: FeedbackStatus): string {
  const step = status === "ACCEPTED" ? "Accepted" : status === "DONE" ? "Done" : status === "DECLINED" ? "Declined" : "New";
  return t[`${kind === "PROBLEM" ? "problem" : "idea"}${step}`];
}

/**
 * Telling us something, and seeing what became of what you told us.
 *
 * The second half is the point. A report that disappears teaches somebody not
 * to bother with the next one; a list that says "Fixed" with a line from
 * whoever fixed it is what makes the next one arrive.
 */
export default async function FeedbackPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (!(await isPluginEnabled("feedback"))) notFound();
  const params = await props.searchParams;
  const rawFrom = typeof params.from === "string" ? params.from : null;
  // Only ever a path on this site, and never anything secret in it.
  const fromPath = redactPath(rawFrom);

  const [user, { t, locale }] = await Promise.all([getCurrentUser(), currentMessages()]);
  const mine = user ? await myFeedback(user.id) : [];
  const dateLocale = dateLocaleFor(locale);

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">{t.feedback.title}</h1>
        <p className="mt-1 text-sm text-sec">{t.feedback.subtitle}</p>
      </div>

      <FeedbackForm
        t={t.feedback}
        signedIn={Boolean(user)}
        fromPath={fromPath === "/feedback" ? null : fromPath}
        defaultKind={params.kind === "idea" ? "IDEA" : "PROBLEM"}
      />

      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-[11px] font-bold tracking-[0.08em] text-ter uppercase">{t.feedback.yours}</h2>
          <ul className="divide-y divide-sep overflow-hidden rounded-xl border border-sep bg-panel">
            {mine.map((report) => (
              <li key={report.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      report.status === "DONE"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "bg-chip text-sec"
                    }`}
                  >
                    {statusText(t.feedback, report.kind, report.status)}
                  </span>
                  <span className="text-ter">
                    {report.kind === "PROBLEM" ? t.feedback.kindProblem : t.feedback.kindIdea} ·{" "}
                    {report.createdAt.toLocaleDateString(dateLocale, { day: "numeric", month: "long", year: "numeric" })}
                  </span>
                </div>
                {report.body && <p className="line-clamp-4 text-sm whitespace-pre-wrap text-ink">{report.body}</p>}
                {report.reply && (
                  <div className="rounded-md bg-chip px-3 py-2 text-sm">
                    <p className="text-[11px] font-semibold text-ter uppercase">{t.feedback.reply}</p>
                    <p className="whitespace-pre-wrap text-ink">{report.reply}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
