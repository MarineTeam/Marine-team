import type { FeedbackChrome } from "@/components/feedback-context";
import { DEFAULT_LOCALE, messagesFor } from "@/lib/i18n";
import { currentMessages } from "@/lib/i18n/locale";
import { getShellNav } from "@/lib/nav";

/**
 * Whether "Tell us" is on, and its words, for the error screen.
 *
 * Read from the shell's navigation, which every page already resolves (and
 * React's cache shares), so this costs no query of its own. It never rejects:
 * if the settings can't be read, the error screen simply goes without its
 * report box — it must not become a second error itself.
 */
export async function feedbackChrome(): Promise<FeedbackChrome> {
  const fallback = messagesFor(DEFAULT_LOCALE).feedback;
  try {
    const [nav, { t }] = await Promise.all([getShellNav(), currentMessages()]);
    return { enabled: nav.plugins.feedback, t: t.feedback };
  } catch {
    return { enabled: false, t: fallback };
  }
}
