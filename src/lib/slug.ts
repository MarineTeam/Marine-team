/**
 * A URL-safe slug from a title somebody typed.
 *
 * Used by the things a member reaches by name rather than by id — an event, a
 * form, a small group. Kept separate from the title so renaming "Mens
 * Breakfast" to "Men's Breakfast" doesn't break a link already printed on a
 * newsletter.
 */
export function slugify(value: string): string {
  return trimHyphens(
    trimHyphens(
      value
        .normalize("NFKD")
        // Strip the marks NFKD just separated out, so "Café" becomes "cafe"
        // rather than losing the letter entirely.
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/['’]/g, "")
        .replace(/[^a-z0-9]+/g, "-"),
    ).slice(0, 80),
  );
}

/**
 * Hyphens off both ends, by walking in from each.
 *
 * Deliberately not `replace(/^-+|-+$/g, "")`. That pattern is quadratic on a
 * long run of hyphens that doesn't reach the end — it retries `-+$` from every
 * hyphen in the run — and this function is handed whatever somebody typed as
 * a title. The line above happens to collapse runs to one hyphen first, so it
 * was never slow in practice; but a guarantee that rests on the line next to
 * it is one a later edit removes without noticing. A loop is linear by
 * construction.
 */
function trimHyphens(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value[start] === "-") start++;
  while (end > start && value[end - 1] === "-") end--;
  return value.slice(start, end);
}

/**
 * `slugify`, then made unique against what is already taken.
 *
 * Appends -2, -3 … rather than a random suffix: a second "Men's Breakfast" is
 * almost always next year's, and `mens-breakfast-2` reads like one.
 * A title with nothing slug-able in it (only punctuation, only non-Latin
 * script) falls back to `fallback`, because an empty slug is a URL collision
 * waiting to happen rather than a 404.
 */
export function uniqueSlug(value: string, taken: Iterable<string>, fallback = "item"): string {
  const base = slugify(value) || fallback;
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}
