/**
 * The small formatting language a news post is written in.
 *
 * Nothing in this app renders stored text as HTML — there is no
 * `dangerouslySetInnerHTML` over anything a person typed (see
 * validation/schemas.ts) — and a news post is the first place that has needed
 * more than a paragraph. So a post is not HTML and is never turned into HTML.
 * It is parsed here into plain data, and `<NewsBody>` renders that data as
 * React elements, which escape every string they are given. A `<script>` in a
 * post is the eleven characters `<script>` on the page, and nothing else.
 *
 * What it understands is deliberately the handful of things a church office
 * actually types, in the shape most people already half-know from email and
 * chat:
 *
 *   ## A heading            ### A smaller one
 *   **bold**  *italic*  _italic_
 *   [words](https://example.org)  and bare https:// links
 *   - a list   1. a numbered list
 *   > a quotation
 *   ![what the picture shows](https://example.org/photo.jpg)   on its own line
 *   ---                     a dividing line
 *
 * One departure from Markdown, on purpose: **a single line break is kept.**
 * Markdown joins consecutive lines into one, which is right for a programmer
 * re-wrapping prose and wrong for somebody typing an address or a list of
 * service times one per line, who would see their lines run together and have
 * no idea why. A blank line still starts a new paragraph.
 *
 * Links and pictures are where text becomes something a browser acts on, so
 * those are the two things checked. A link goes to http(s), mailto, tel, or a
 * path on this site, and anything else — `javascript:` above all — is printed
 * as its words with no link. A picture must come over https or from this site.
 */

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong"; children: Inline[] }
  | { kind: "em"; children: Inline[] }
  | { kind: "link"; href: string; children: Inline[] }
  | { kind: "break" };

export type Block =
  | { kind: "paragraph"; content: Inline[] }
  | { kind: "heading"; level: 2 | 3; content: Inline[] }
  | { kind: "list"; ordered: boolean; start: number; items: Inline[][] }
  | { kind: "quote"; content: Inline[] }
  | { kind: "image"; src: string; alt: string }
  | { kind: "rule" };

const LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

/** Whitespace or control characters, which a browser strips from a URL before reading it. */
const URL_NOISE = /[\s\u0000-\u001f\u007f-\u009f]/;

/**
 * A path on this site, written the way somebody would: `/events/carols`.
 *
 * Not `//host`, which a browser reads as another site, and not `/\host`,
 * which most browsers quietly read the same way. Nothing a browser would strip
 * either: "/\t/evil.example" becomes "//evil.example" by the time it is
 * followed.
 */
function isSitePath(value: string): boolean {
  return value.startsWith("/") && value[1] !== "/" && value[1] !== "\\" && !URL_NOISE.test(value);
}

/**
 * Where a link may go, as the browser will be handed it — or null.
 *
 * The protocol is read from the URL as parsed, not from the text as typed, and
 * the parsed form is what is returned. Those differ exactly when somebody is
 * being clever: "java\tscript:alert(1)" doesn't start with "javascript:", but
 * a browser strips the tab and runs it. Parsed, its protocol is `javascript:`
 * and it is refused.
 */
export function safeHref(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (isSitePath(value)) return value;
  if (value.startsWith("#") && !URL_NOISE.test(value)) return value;
  try {
    const url = new URL(value);
    return LINK_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Where a picture may come from — https or this site — or null.
 *
 * Narrower than a link. Plain http is refused because the browser would block
 * it on an https page anyway, leaving a broken picture and no reason why; and
 * a picture loads by itself the moment the page opens, which a link never does.
 */
export function safeImageSrc(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (isSitePath(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------- inline --
//
// Linear in the length of what was typed, whatever was typed. That is a
// property somebody has to design for here: this runs on every view of a
// post, and in the editor on every keystroke. The obvious way — each `*`,
// `**` or `[` searching forward for its closer — is quadratic when nothing
// closes, and 20,000 unclosed asterisks took six seconds a view. So each run
// of text is scanned once (`scanInline`), noting for every position where the
// next possible closer of each kind is, and an opener looks its closer up
// rather than searching. No regular expression here can backtrack either:
// the ones left are anchored, or sticky with nothing after a single greedy run.

/** What a backslash may stand in front of to mean "this character, literally". */
const ESCAPABLE = new Set(["\\", "*", "_", "[", "]", "(", ")", "#", "-", "+", ".", "!", ">", "`"]);

/** Characters that end a bare link when they are its last, since they are almost always the sentence's. */
const TRAILING_PUNCTUATION = new Set([".", ",", ";", ":", "!", "?", "'", '"', "’", "”"]);

/** A bare address, read from a given position (`y`, sticky) — one greedy run, nothing after it to backtrack into. */
const BARE_URL = /https?:\/\/[^\s<>]+/iy;

/**
 * How deep formatting may nest before the rest is shown as typed. The closer
 * rules already keep real nesting to a handful of levels (bold, italic, a
 * link); this is the backstop that keeps it so if those rules ever change.
 */
const MAX_INLINE_DEPTH = 8;

const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);
const isSpace = (char: string | undefined) => char === undefined || /\s/.test(char);

const text = (value: string): Inline => ({ kind: "text", text: value });

function pushText(out: Inline[], text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last?.kind === "text") last.text += text;
  else out.push({ kind: "text", text });
}

/**
 * For each position, the nearest position at or after it where each kind of
 * closer could be, or -1. Built in one pass from the right, so finding a
 * closer is a lookup rather than a search.
 *
 * Whether a character can close depends only on its neighbours, never on
 * where its opener was — which is what makes one table serve every opener:
 *
 *  - `**` closes bold wherever it isn't escaped;
 *  - `*` closes italic when it isn't half of a `**` and doesn't follow a
 *    space, so "2 * 3 * 4" and a lone asterisk stay asterisks;
 *  - `_` closes italic at the end of a word only, so snake_case_names stay
 *    whole;
 *  - `]` ends a link's words; `)` or a space ends its address.
 */
type InlineScan = {
  strong: Int32Array;
  starClose: Int32Array;
  underscoreClose: Int32Array;
  bracket: Int32Array;
  addressEnd: Int32Array;
};

function scanInline(source: string): InlineScan {
  const n = source.length;
  // Escapes read left to right, the way parseInline reads them, so "\\*" is
  // a backslash and then a live asterisk.
  const escaped = new Uint8Array(n + 1);
  for (let i = 0; i < n; i++) {
    if (source[i] === "\\" && ESCAPABLE.has(source[i + 1] ?? "")) {
      escaped[i + 1] = 1;
      i++;
    }
  }

  const table = () => new Int32Array(n + 2).fill(-1);
  const scan: InlineScan = {
    strong: table(),
    starClose: table(),
    underscoreClose: table(),
    bracket: table(),
    addressEnd: table(),
  };

  for (let j = n - 1; j >= 0; j--) {
    const char = source[j];
    const live = escaped[j] === 0;
    const before = source[j - 1];
    const after = source[j + 1];
    scan.strong[j] = live && char === "*" && after === "*" ? j : scan.strong[j + 1];
    scan.starClose[j] =
      live && char === "*" && after !== "*" && before !== "*" && !isSpace(before) ? j : scan.starClose[j + 1];
    scan.underscoreClose[j] =
      live && char === "_" && !isSpace(before) && !isWordChar(after) ? j : scan.underscoreClose[j + 1];
    scan.bracket[j] = live && char === "]" ? j : scan.bracket[j + 1];
    scan.addressEnd[j] = char === ")" || isSpace(char) ? j : scan.addressEnd[j + 1];
  }
  return scan;
}

/**
 * `[words](where)` at `start`, or null if it isn't one.
 *
 * The address runs to the first `)` or space, so a title after it isn't
 * supported — nobody writing a church notice adds one. Brackets in the words
 * need a backslash.
 */
function matchLink(
  source: string,
  scan: InlineScan,
  start: number,
): { text: string; target: string; end: number } | null {
  const close = scan.bracket[start + 1];
  if (close === -1 || source[close + 1] !== "(") return null;
  const end = scan.addressEnd[close + 2];
  if (end === -1 || source[end] !== ")") return null;
  return { text: source.slice(start + 1, close), target: source.slice(close + 2, end), end: end + 1 };
}

/**
 * A bare address with the sentence's own punctuation taken off the end —
 * "see https://example.org/carols." links without the full stop, and
 * "(see https://example.org)" without the bracket, unless the address opened
 * one of its own, as Wikipedia's do.
 *
 * Counted rather than re-matched: the brackets are tallied once and the end
 * walked back, so a thousand closing brackets cost a thousand steps.
 */
function trimBareUrl(raw: string): string {
  let end = raw.length;
  const dropPunctuation = () => {
    while (end > 0 && TRAILING_PUNCTUATION.has(raw[end - 1])) end--;
  };
  dropPunctuation();
  let opens = 0;
  let closes = 0;
  for (let k = 0; k < end; k++) {
    if (raw[k] === "(") opens++;
    else if (raw[k] === ")") closes++;
  }
  while (end > 0 && raw[end - 1] === ")" && closes > opens) {
    end--;
    closes--;
    dropPunctuation();
  }
  return raw.slice(0, end);
}

/**
 * One line's worth of words into inline pieces.
 *
 * `inLink` turns off the things that would put a link inside a link, which a
 * browser untangles in ways nobody intended.
 */
export function parseInline(source: string, inLink = false, depth = 0): Inline[] {
  if (depth >= MAX_INLINE_DEPTH) return source ? [text(source)] : [];
  const scan = scanInline(source);
  const out: Inline[] = [];
  let i = 0;

  while (i < source.length) {
    const char = source[i];

    if (char === "\\" && ESCAPABLE.has(source[i + 1] ?? "")) {
      pushText(out, source[i + 1]);
      i += 2;
      continue;
    }

    if (char === "[" && !inLink) {
      const link = matchLink(source, scan, i);
      if (link) {
        const href = safeHref(link.target);
        const children = parseInline(link.text, true, depth + 1);
        if (href && children.length > 0) {
          out.push({ kind: "link", href, children });
        } else {
          // An address that isn't allowed loses its link and keeps its words,
          // so the sentence still reads — it just doesn't go anywhere.
          for (const child of children) {
            if (child.kind === "text") pushText(out, child.text);
            else out.push(child);
          }
        }
        i = link.end;
        continue;
      }
    }

    if (char === "*" && source[i + 1] === "*" && !isSpace(source[i + 2])) {
      const close = scan.strong[i + 2];
      if (close > i + 2 && !isSpace(source[close - 1])) {
        out.push({ kind: "strong", children: parseInline(source.slice(i + 2, close), inLink, depth + 1) });
        i = close + 2;
        continue;
      }
    }

    // An opener must be followed by something other than a space, and an
    // underscore only opens at the start of a word.
    if ((char === "*" || char === "_") && !isSpace(source[i + 1]) && !(char === "_" && isWordChar(source[i - 1]))) {
      const close = (char === "*" ? scan.starClose : scan.underscoreClose)[i + 1];
      if (close !== -1) {
        out.push({ kind: "em", children: parseInline(source.slice(i + 1, close), inLink, depth + 1) });
        i = close + 1;
        continue;
      }
    }

    if ((char === "h" || char === "H") && !inLink && !isWordChar(source[i - 1])) {
      BARE_URL.lastIndex = i;
      const raw = BARE_URL.exec(source)?.[0];
      if (raw) {
        const url = trimBareUrl(raw);
        const href = url.length > "https://".length ? safeHref(url) : null;
        if (href) {
          out.push({ kind: "link", href, children: [text(url)] });
          i += url.length;
        } else {
          // Not an address that may be linked: the whole of it goes down as
          // words, once, rather than being re-read from its next character —
          // which for "(https://[…" repeated is how this used to be quadratic.
          pushText(out, raw);
          i += raw.length;
        }
        continue;
      }
    }

    pushText(out, char);
    i++;
  }

  return out;
}

/** Several lines of one block, each parsed, with the line breaks kept between them. */
function linesInline(lines: string[]): Inline[] {
  const out: Inline[] = [];
  lines.forEach((line, index) => {
    if (index > 0) out.push({ kind: "break" });
    for (const piece of parseInline(line)) {
      if (piece.kind === "text") pushText(out, piece.text);
      else out.push(piece);
    }
  });
  return out;
}

// ----------------------------------------------------------------- blocks --

/** Just the opening hashes and the space after them. The rest of a heading is read by `headingText`, not by a pattern. */
const HEADING_START = /^(#{1,6})\s+/;
const RULE = /^(?:-{3,}|\*{3,}|_{3,})\s*$/;
const IMAGE = /^!\[([^\]]*)\]\((\S+)\)\s*$/;
const BULLET = /^[-*•]\s+(.*)$/;
const NUMBERED = /^(\d{1,9})[.)]\s+(.*)$/;
const QUOTE = /^>\s?(.*)$/;

/**
 * A heading's words, without the closing hashes some people add ("## Title ##").
 *
 * A loop rather than the obvious `(.+?)\s*#*\s*$`, which backtracks between
 * its two `\s*` for every character the lazy group takes — cubic, and a
 * heading followed by 8,000 spaces took a minute. Only hashes set off by a
 * space count as closing, so "## Learn C#" keeps its hash.
 */
function headingText(rest: string): string {
  let end = rest.length;
  while (end > 0 && rest[end - 1] === "#") end--;
  // No closing hashes; nothing but hashes; or hashes that are part of a word.
  if (end === rest.length || end === 0 || !isSpace(rest[end - 1])) return rest;
  while (end > 0 && isSpace(rest[end - 1])) end--;
  return rest.slice(0, end);
}

/**
 * A whole post into blocks.
 *
 * Line by line, and forgiving: there is no input this refuses, because the
 * person typing is a volunteer in the church office and not a programmer, and
 * the worst a mistake can do is show some asterisks.
 */
export function parseNewsBody(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];

  let paragraph: string[] = [];
  let quote: string[] = [];
  let list: { ordered: boolean; start: number; items: string[][] } | null = null;

  const flush = () => {
    if (paragraph.length > 0) blocks.push({ kind: "paragraph", content: linesInline(paragraph) });
    if (quote.length > 0) blocks.push({ kind: "quote", content: linesInline(quote) });
    if (list) {
      blocks.push({
        kind: "list",
        ordered: list.ordered,
        start: list.start,
        items: list.items.map((item) => linesInline(item)),
      });
    }
    paragraph = [];
    quote = [];
    list = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flush();
      continue;
    }

    // An indented line straight after a list item carries on that item.
    if (list && /^\s+\S/.test(line) && !BULLET.test(trimmed) && !NUMBERED.test(trimmed)) {
      list.items[list.items.length - 1].push(trimmed);
      continue;
    }

    const heading = HEADING_START.exec(trimmed);
    if (heading) {
      flush();
      // The post's title is the page's one h1, so a single # is the largest
      // heading the body gets.
      blocks.push({
        kind: "heading",
        level: heading[1].length <= 2 ? 2 : 3,
        content: parseInline(headingText(trimmed.slice(heading[0].length))),
      });
      continue;
    }

    if (RULE.test(trimmed)) {
      flush();
      blocks.push({ kind: "rule" });
      continue;
    }

    const image = IMAGE.exec(trimmed);
    if (image) {
      const src = safeImageSrc(image[2]);
      flush();
      // A picture from somewhere it may not come from is shown exactly as it
      // was typed — not read as a link, which would leave a stray "!x)" and no
      // clue — so the writer can see which address was the problem.
      blocks.push(
        src ? { kind: "image", src, alt: image[1].trim() } : { kind: "paragraph", content: [text(trimmed)] },
      );
      continue;
    }

    const bullet = BULLET.exec(trimmed);
    const numbered = bullet ? null : NUMBERED.exec(trimmed);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, start: numbered ? Number(numbered[1]) : 1, items: [] };
      }
      list.items.push([(bullet ? bullet[1] : numbered![2]).trim()]);
      continue;
    }

    const quoted = QUOTE.exec(trimmed);
    if (quoted) {
      if (paragraph.length > 0 || list) flush();
      quote.push(quoted[1]);
      continue;
    }

    if (quote.length > 0 || list) flush();
    paragraph.push(trimmed);
  }

  flush();
  return blocks;
}

// ------------------------------------------------------------- plain text --

function inlineText(content: readonly Inline[]): string {
  return content
    .map((piece) => {
      switch (piece.kind) {
        case "text":
          return piece.text;
        case "break":
          return " ";
        default:
          return inlineText(piece.children);
      }
    })
    .join("");
}

/**
 * A post as plain words, formatting gone — for the list's excerpt, a link
 * preview, the feed and a notification, none of which can show bold.
 *
 * Headings and pictures are left out: a heading reads oddly run into the
 * sentence after it, and a picture's description is not what the post says.
 */
export function plainText(blocks: readonly Block[]): string {
  return blocks
    .map((block) => {
      switch (block.kind) {
        case "paragraph":
        case "quote":
          return inlineText(block.content);
        case "list":
          return block.items.map(inlineText).join("; ");
        default:
          return "";
      }
    })
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The first picture in a post, for a list or a link preview when it has no cover of its own. */
export function firstImage(blocks: readonly Block[]): { src: string; alt: string } | null {
  const image = blocks.find((block): block is Extract<Block, { kind: "image" }> => block.kind === "image");
  return image ? { src: image.src, alt: image.alt } : null;
}
