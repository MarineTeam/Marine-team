import { STANDALONE_ATTRIBUTE } from "@/lib/standalone";

/**
 * What a problem report can say about the browser it came from, without
 * asking: installed app or tab, online or not, and which build the page is.
 *
 * Read at the moment of sending, in the browser. The build is written into
 * the bundle at build time (next.config.ts), so it names the code actually
 * running in front of the reporter — which, on a phone that kept a tab open
 * across a deploy, isn't the code on the server any more.
 */
export function browserContext(): { installed: boolean | null; online: boolean | null; pageVersion: string | null } {
  return {
    installed: typeof document === "undefined" ? null : document.documentElement.hasAttribute(STANDALONE_ATTRIBUTE),
    online: typeof navigator === "undefined" ? null : navigator.onLine,
    pageVersion: process.env.BUILD_VERSION || null,
  };
}
