import { TellUsLink } from "@/components/tell-us-link";
import { getBranding } from "@/lib/branding";
import { currentMessages } from "@/lib/i18n/locale";
import { getShellNav } from "@/lib/nav";

/**
 * `only-browser`, not `only-web`: a footer is a website thing at every width,
 * so it goes when the app is installed — including on a desktop, where the
 * rest of the website layout stays. An installed app ends at its own chrome.
 */
export async function Footer() {
  const [branding, nav, { t }] = await Promise.all([
    getBranding(),
    // Already resolved for the sidebar on this request; and if it can't be,
    // the footer goes without the link rather than failing the page.
    getShellNav().catch(() => null),
    currentMessages(),
  ]);

  return (
    <footer className="only-browser border-t border-sep py-6 text-center text-sm text-sec">
      © {new Date().getFullYear()} {branding.name}
      {nav?.plugins.feedback && (
        <>
          {" · "}
          <TellUsLink label={t.feedback.title} className="hover:underline" />
        </>
      )}
    </footer>
  );
}
