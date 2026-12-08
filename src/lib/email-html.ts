/**
 * Building email bodies from text people typed.
 *
 * Email is HTML whether we like it or not, so the rule the app keeps on its
 * own pages — nothing typed is ever markup — has to be kept here by hand:
 * every string that came from a person goes through `escapeHtml` before it is
 * placed in a template, and the only tags in an email are the ones written in
 * this file and its callers.
 */

/** Text made safe to place in HTML, in an element or an attribute. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Plain text as HTML paragraphs: a blank line starts a new paragraph and a
 * single line break is kept.
 *
 * This replaces wrapping the whole message in one `<p>`, which HTML collapses
 * into a single run — "Service moved.\n\nMeet in the hall." arrived as one
 * line, and a list of times arrived as one long sentence.
 */
export function paragraphsHtml(text: string, style = ""): string {
  const attr = style ? ` style="${escapeHtml(style)}"` : "";
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p${attr}>${paragraph.split("\n").map(escapeHtml).join("<br>")}</p>`)
    .join("\n");
}
