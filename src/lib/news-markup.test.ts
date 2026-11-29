import { describe, expect, it } from "vitest";
import {
  firstImage,
  parseInline,
  parseNewsBody,
  plainText,
  safeHref,
  safeImageSrc,
  type Block,
  type Inline,
} from "./news-markup";

const text = (value: string): Inline => ({ kind: "text", text: value });

/** Every href anywhere in a parsed post — what the attack tests below care about. */
function hrefsIn(blocks: Block[]): string[] {
  const found: string[] = [];
  const walk = (pieces: Inline[]) => {
    for (const piece of pieces) {
      if (piece.kind === "link") found.push(piece.href);
      if ("children" in piece) walk(piece.children);
    }
  };
  for (const block of blocks) {
    if ("content" in block) walk(block.content);
    if (block.kind === "list") block.items.forEach(walk);
  }
  return found;
}

describe("safeHref", () => {
  it.each([
    ["https://example.org/carols", "https://example.org/carols"],
    ["http://example.org", "http://example.org/"],
    ["mailto:office@example.org", "mailto:office@example.org"],
    ["tel:+441234567890", "tel:+441234567890"],
    ["/events/carols", "/events/carols"],
    ["#times", "#times"],
    ["  https://example.org  ", "https://example.org/"],
  ])("lets %j through as %j", (input, expected) => {
    expect(safeHref(input)).toBe(expected);
  });

  it.each([
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    // A browser strips the tab and newline and runs these; the parsed protocol
    // is what is checked, so they are refused.
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    // Read by a browser as another site.
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "events/carols",
    "",
    "   ",
  ])("refuses %j", (input) => {
    expect(safeHref(input)).toBeNull();
  });
});

describe("safeImageSrc", () => {
  it("takes https and paths on this site", () => {
    expect(safeImageSrc("https://cdn.example.org/a.jpg")).toBe("https://cdn.example.org/a.jpg");
    expect(safeImageSrc("/brand/hall.jpg")).toBe("/brand/hall.jpg");
  });

  it("refuses plain http, which an https page would block anyway", () => {
    expect(safeImageSrc("http://example.org/a.jpg")).toBeNull();
  });

  it.each(["javascript:alert(1)", "data:image/svg+xml,<svg onload=alert(1)>", "//evil.example/a.jpg"])(
    "refuses %j",
    (input) => {
      expect(safeImageSrc(input)).toBeNull();
    },
  );
});

describe("parseInline", () => {
  it("leaves plain words alone", () => {
    expect(parseInline("Tea after the service")).toEqual([text("Tea after the service")]);
  });

  it("reads bold and italic", () => {
    expect(parseInline("Bring **a friend** and *a cake*")).toEqual([
      text("Bring "),
      { kind: "strong", children: [text("a friend")] },
      text(" and "),
      { kind: "em", children: [text("a cake")] },
    ]);
  });

  it("reads underscores as italic at the edge of a word", () => {
    expect(parseInline("it was _wonderful_.")).toEqual([
      text("it was "),
      { kind: "em", children: [text("wonderful")] },
      text("."),
    ]);
  });

  it("leaves underscores inside a word alone", () => {
    expect(parseInline("see file_name_here")).toEqual([text("see file_name_here")]);
  });

  it("leaves arithmetic and lone asterisks alone", () => {
    expect(parseInline("2 * 3 * 4")).toEqual([text("2 * 3 * 4")]);
    expect(parseInline("a * at the end")).toEqual([text("a * at the end")]);
    expect(parseInline("** not bold **")).toEqual([text("** not bold **")]);
  });

  it("nests italic inside bold", () => {
    expect(parseInline("**very *much* so**")).toEqual([
      {
        kind: "strong",
        children: [text("very "), { kind: "em", children: [text("much")] }, text(" so")],
      },
    ]);
  });

  it("honours a backslash", () => {
    expect(parseInline("\\*not italic\\*")).toEqual([text("*not italic*")]);
  });

  it("reads a link", () => {
    expect(parseInline("Read [the minutes](/news/minutes) first")).toEqual([
      text("Read "),
      { kind: "link", href: "/news/minutes", children: [text("the minutes")] },
      text(" first"),
    ]);
  });

  it("keeps the words of a link it won't make, and drops the address", () => {
    expect(parseInline("[click me](javascript:alert(1))")).toEqual([text("click me)")]);
    expect(parseInline("[click me](data:text/html,hi)")).toEqual([text("click me")]);
  });

  it("links a bare address and leaves the sentence's full stop outside it", () => {
    expect(parseInline("Details at https://example.org/carols.")).toEqual([
      text("Details at "),
      { kind: "link", href: "https://example.org/carols", children: [text("https://example.org/carols")] },
      text("."),
    ]);
  });

  it("leaves a closing bracket outside a bare address unless the address opened one", () => {
    expect(parseInline("(see https://example.org/a)")).toEqual([
      text("(see "),
      { kind: "link", href: "https://example.org/a", children: [text("https://example.org/a")] },
      text(")"),
    ]);
    const wiki = parseInline("https://en.wikipedia.org/wiki/Advent_(season)");
    expect(wiki).toHaveLength(1);
    expect(wiki[0]).toMatchObject({ kind: "link", href: "https://en.wikipedia.org/wiki/Advent_(season)" });
  });

  it("doesn't put a link inside a link", () => {
    expect(parseInline("[https://example.org](https://example.org)")).toEqual([
      { kind: "link", href: "https://example.org/", children: [text("https://example.org")] },
    ]);
  });
});

describe("parseNewsBody", () => {
  it("splits paragraphs on a blank line and keeps single line breaks", () => {
    expect(parseNewsBody("St Mary's Hall\nChurch Lane\n\nDoors at 7.")).toEqual([
      { kind: "paragraph", content: [text("St Mary's Hall"), { kind: "break" }, text("Church Lane")] },
      { kind: "paragraph", content: [text("Doors at 7.")] },
    ]);
  });

  it("treats Windows line endings like any other", () => {
    expect(parseNewsBody("one\r\ntwo\r\n\r\nthree")).toHaveLength(2);
  });

  it("makes # and ## the larger heading and anything deeper the smaller", () => {
    const blocks = parseNewsBody("# One\n## Two\n### Three\n#### Four");
    expect(blocks.map((b) => (b.kind === "heading" ? b.level : null))).toEqual([2, 2, 3, 3]);
  });

  it("doesn't read a hashtag as a heading", () => {
    expect(parseNewsBody("#blessed")).toEqual([{ kind: "paragraph", content: [text("#blessed")] }]);
  });

  it("reads bulleted and numbered lists, and where a numbered one starts", () => {
    expect(parseNewsBody("- Tea\n* Coffee\n• Squash")).toEqual([
      { kind: "list", ordered: false, start: 1, items: [[text("Tea")], [text("Coffee")], [text("Squash")]] },
    ]);
    expect(parseNewsBody("3. Third\n4) Fourth")).toEqual([
      { kind: "list", ordered: true, start: 3, items: [[text("Third")], [text("Fourth")]] },
    ]);
  });

  it("carries an indented line on as part of the list item above it", () => {
    expect(parseNewsBody("- Sunday 10am\n  in the main hall\n- Sunday 6pm")).toEqual([
      {
        kind: "list",
        ordered: false,
        start: 1,
        items: [[text("Sunday 10am"), { kind: "break" }, text("in the main hall")], [text("Sunday 6pm")]],
      },
    ]);
  });

  it("ends a list at an unindented line, rather than swallowing the next paragraph", () => {
    expect(parseNewsBody("- Tea\n- Coffee\nBring a friend!").map((b) => b.kind)).toEqual(["list", "paragraph"]);
  });

  it("starts a new list when bullets turn into numbers", () => {
    expect(parseNewsBody("- a\n1. b").map((b) => b.kind)).toEqual(["list", "list"]);
  });

  it("reads a quotation across lines", () => {
    expect(parseNewsBody("> The Lord is my shepherd\n> I shall not want")).toEqual([
      {
        kind: "quote",
        content: [text("The Lord is my shepherd"), { kind: "break" }, text("I shall not want")],
      },
    ]);
  });

  it("reads a dividing line", () => {
    expect(parseNewsBody("above\n\n---\n\nbelow").map((b) => b.kind)).toEqual(["paragraph", "rule", "paragraph"]);
  });

  it("reads a picture on its own line", () => {
    expect(parseNewsBody("![The new roof](https://cdn.example.org/roof.jpg)")).toEqual([
      { kind: "image", src: "https://cdn.example.org/roof.jpg", alt: "The new roof" },
    ]);
  });

  it("shows a picture from somewhere it may not come from as the text that was typed", () => {
    const blocks = parseNewsBody("![x](javascript:alert(1))");
    expect(blocks.map((b) => b.kind)).toEqual(["paragraph"]);
    expect(plainText(blocks)).toContain("javascript:alert(1)");
    expect(hrefsIn(blocks)).toEqual([]);
  });

  it("refuses to make any link a browser would run, wherever it is written", () => {
    const blocks = parseNewsBody(
      [
        "## [heading](javascript:alert(1))",
        "[para](javascript:alert(1)) and **[bold](vbscript:x)**",
        "- [item](data:text/html,x)",
        "> [quote](java\tscript:alert(1))",
        "javascript:alert(1) typed bare",
      ].join("\n"),
    );
    expect(hrefsIn(blocks)).toEqual([]);
  });

  it("keeps markup as the words it is, since nothing here is ever HTML", () => {
    expect(parseNewsBody("<script>alert(1)</script>")).toEqual([
      { kind: "paragraph", content: [text("<script>alert(1)</script>")] },
    ]);
  });

  it("gives nothing for nothing", () => {
    expect(parseNewsBody("")).toEqual([]);
    expect(parseNewsBody("\n\n   \n")).toEqual([]);
  });
});

describe("plainText", () => {
  it("drops formatting, headings and pictures, and runs the rest together", () => {
    const blocks = parseNewsBody(
      "## Christmas\n\nJoin us for **carols** on the 21st.\n\n![tree](/tree.jpg)\n\n- mince pies\n- mulled wine",
    );
    expect(plainText(blocks)).toBe("Join us for carols on the 21st. mince pies; mulled wine");
  });

  it("turns line breaks into spaces", () => {
    expect(plainText(parseNewsBody("one\ntwo"))).toBe("one two");
  });
});

describe("firstImage", () => {
  it("finds the first picture, or none", () => {
    expect(firstImage(parseNewsBody("hi\n\n![a](/a.jpg)\n\n![b](/b.jpg)"))).toEqual({ src: "/a.jpg", alt: "a" });
    expect(firstImage(parseNewsBody("no pictures"))).toBeNull();
  });
});

describe("pictures with brackets in the address", () => {
  it("takes the address up to the line's last bracket", () => {
    expect(parseNewsBody("![a](https://cdn.example.org/a_(1).jpg)")).toEqual([
      { kind: "image", src: "https://cdn.example.org/a_(1).jpg", alt: "a" },
    ]);
  });
});

describe("headings' closing hashes", () => {
  it("takes off closing hashes set off by a space", () => {
    expect(parseNewsBody("## Christmas ##")).toEqual([{ kind: "heading", level: 2, content: [text("Christmas")] }]);
  });

  it("keeps a hash that is part of a word", () => {
    expect(parseNewsBody("## Learn C#")).toEqual([{ kind: "heading", level: 2, content: [text("Learn C#")] }]);
  });

  it("keeps a heading that is nothing but hashes as typed", () => {
    expect(parseNewsBody("## ###")).toEqual([{ kind: "heading", level: 2, content: [text("###")] }]);
  });
});

describe("a bare address that may not be linked", () => {
  it("goes down as the words typed, and the rest of the line is still read", () => {
    const blocks = parseNewsBody("see http://[oops and *this*");
    expect(hrefsIn(blocks)).toEqual([]);
    expect(blocks).toEqual([
      {
        kind: "paragraph",
        content: [text("see http://[oops and "), { kind: "em", children: [text("this")] }],
      },
    ]);
  });
});

/**
 * Linear in what was typed, whatever was typed.
 *
 * The parser runs on every view of a post and on every keystroke in the
 * editor, so a body that makes it slow is a page that makes the server slow.
 * Each input here is built to make a naive parser backtrack or re-scan, at the
 * API's 50,000-character cap. An earlier version took a minute on the first
 * one at a sixth of this size, and seconds on several others; this one takes
 * milliseconds. The bound is a generous second so a slow CI machine can't
 * make it flaky, while anything quadratic still blows straight through it.
 */
describe("hostile input", () => {
  const N = 50_000;
  it.each([
    ["a heading followed by spaces", "# a" + " ".repeat(N) + "b"],
    ["a heading followed by spaced hashes", "# a" + " #".repeat(N / 2) + "b"],
    ["a bare address trailing full stops", "https://a" + ".".repeat(N) + "x"],
    ["a bare address trailing closing brackets", "https://a" + ")".repeat(N)],
    ["rejected addresses, repeated", "(https://[".repeat(N / 10)],
    ["asterisks that never close", "*a ".repeat(N / 3)],
    ["double asterisks that never close", "**a ".repeat(N / 4)],
    ["underscores that never close", "_a ".repeat(N / 3)],
    ["brackets that never close", "[".repeat(N)],
    ["link openings with no closing bracket", "[](".repeat(N / 3)],
    ["formatting nested as deep as it will go", "**_*[".repeat(N / 5)],
    ["a picture's address of closing brackets", "![a](" + ")".repeat(N) + "x"],
  ])("parses %s quickly", (_name, input) => {
    const started = performance.now();
    parseNewsBody(input);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
