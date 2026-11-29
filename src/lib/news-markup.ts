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

/** What a backslash may stand in front of to mean "this character, literally". */
const ESCAPABLE = new Set(["\\", "*", "_", "[", "]", "(", ")", "#", "-", "+", ".", "!", ">", "`"]);

/** Characters that end a bare link when they are its last, since they are almost always the sentence's. */
const TRAILING_PUNCTUATION = /[.,;:!?'"’”]+$/;

const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);
const isSpace = (char: string | undefined) => char === undefined || /\s/.test(char);

const text = (value: string): Inline => ({ kind: "text", text: value });

function pushText(out: Inline[], text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last?.kind === "text") last.text += text;
  else out.push({ kind: "text", text });
}

/** The index of the next unescaped `marker` at or after `from`, or -1. */
function findUnescaped(source: string, marker: string, from: number): number {
  for (let i = from; i <= source.length - marker.length; i++) {
    if (source[i] === "\\") {
      i++;
      continue;
    }
    if (source.startsWith(marker, i)) return i;
  }
  return -1;
}

/**
 * Where an emphasis run opened at `open` closes, or -1.
 *
 * The rules that keep `snake_case_names`, `2*3*4` and a lone asterisk from
 * turning half a sentence italic: the opener must be followed by something
 * other than a space, the closer preceded by something other than a space,
 * and an underscore only counts at the edge of a word.
 */
function findEmphasisClose(source: string, open: number, marker: "*" | "_"): number {
  if (isSpace(source[open + 1])) return -1;
  if (marker === "_" && isWordChar(source[open - 1])) return -1;
  for (let i = open + 1; i < source.length; i++) {
    if (source[i] === "\\") {
      i++;
      continue;
    }
    if (source[i] !== marker) continue;
    // `**` inside an `*` run belongs to a bold run, not to this one.
    if (marker === "*" && (source[i + 1] === "*" || source[i - 1] === "*")) continue;
    if (isSpace(source[i - 1])) continue;
    if (marker === "_" && isWordChar(source[i + 1])) continue;
    return i;
  }
  return -1;
}

/**
 * `[words](where)` at `start`, or null if it isn't one.
 *
 * The address runs to the first `)` or space, so a title after it isn't
 * supported — nobody writing a church notice adds one. Brackets in the words
 * need a backslash.
 */
function matchLink(source: string, start: number): { text: string; target: string; end: number } | null {
  const close = findUnescaped(source, "]", start + 1);
  if (close === -1 || source[close + 1] !== "(") return null;
  let end = close + 2;
  while (end < source.length && source[end] !== ")" && !/\s/.test(source[end])) end++;
  if (source[end] !== ")") return null;
  return { text: source.slice(start + 1, close), target: source.slice(close + 2, end), end: end + 1 };
}

/** A bare `http(s)://…` at `start`, trimmed of the sentence's own punctuation, or null. */
function matchBareUrl(source: string, start: number): { url: string; end: number } | null {
  const match = /^https?:\/\/[^\s<>]+/i.exec(source.slice(start));
  if (!match) return null;
  let url = match[0].replace(TRAILING_PUNCTUATION, "");
  // "(see https://example.org)" — the bracket is the sentence's, unless the
  // address opened one of its own.
  while (url.endsWith(")") && (url.match(/\(/g)?.length ?? 0) < (url.match(/\)/g)?.length ?? 0)) {
    url = url.slice(0, -1).replace(TRAILING_PUNCTUATION, "");
  }
  return url.length > "https://".length ? { url, end: start + url.length } : null;
}

/**
 * One line's worth of words into inline pieces.
 *
 * `inLink` turns off the things that would put a link inside a link, which a
 * browser untangles in ways nobody intended.
 */
export function parseInline(source: string, inLink = false): Inline[] {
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
      const link = matchLink(source, i);
      if (link) {
        const href = safeHref(link.target);
        const children = parseInline(link.text, true);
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
      const close = findUnescaped(source, "**", i + 2);
      if (close > i + 2 && !isSpace(source[close - 1])) {
        out.push({ kind: "strong", children: parseInline(source.slice(i + 2, close), inLink) });
        i = close + 2;
        continue;
      }
    }

    if (char === "*" || char === "_") {
      const close = findEmphasisClose(source, i, char);
      if (close !== -1) {
        out.push({ kind: "em", children: parseInline(source.slice(i + 1, close), inLink) });
        i = close + 1;
        continue;
      }
    }

    if ((char === "h" || char === "H") && !inLink && !isWordChar(source[i - 1])) {
      const bare = matchBareUrl(source, i);
      const href = bare ? safeHref(bare.url) : null;
      if (bare && href) {
        out.push({ kind: "link", href, children: [{ kind: "text", text: bare.url }] });
        i = bare.end;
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

const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const RULE = /^(?:-{3,}|\*{3,}|_{3,})\s*$/;
const IMAGE = /^!\[([^\]]*)\]\((\S+)\)\s*$/;
const BULLET = /^[-*•]\s+(.*)$/;
const NUMBERED = /^(\d{1,9})[.)]\s+(.*)$/;
const QUOTE = /^>\s?(.*)$/;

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

    const heading = HEADING.exec(trimmed);
    if (heading) {
      flush();
      // The post's title is the page's one h1, so a single # is the largest
      // heading the body gets.
      blocks.push({ kind: "heading", level: heading[1].length <= 2 ? 2 : 3, content: parseInline(heading[2]) });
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
