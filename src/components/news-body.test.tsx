import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NewsBody } from "./news-body";

/**
 * What a post looks like once rendered — which is where the one property that
 * matters about it either holds or doesn't: nothing a writer types becomes
 * markup. The parser's tests check the data; these check the page.
 */

describe("NewsBody", () => {
  it("renders headings, emphasis, lists, quotes, pictures and links as elements", () => {
    const { container } = render(
      <NewsBody
        source={[
          "## Christmas at St Mary's",
          "",
          "Join us for **carols** and *mince pies*.",
          "",
          "- Sunday 21st, 6pm",
          "- Christmas Eve, 11.30pm",
          "",
          "> Glory to God in the highest",
          "",
          "![The choir](https://cdn.example.org/choir.jpg)",
          "",
          "Details on [the events page](/events) or at https://example.org.",
        ].join("\n")}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Christmas at St Mary's" })).toBeInTheDocument();
    expect(container.querySelector("strong")).toHaveTextContent("carols");
    expect(container.querySelector("em")).toHaveTextContent("mince pies");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Sunday 21st, 6pm",
      "Christmas Eve, 11.30pm",
    ]);
    expect(container.querySelector("blockquote")).toHaveTextContent("Glory to God in the highest");
    expect(screen.getByRole("img", { name: "The choir" })).toHaveAttribute("src", "https://cdn.example.org/choir.jpg");
    expect(screen.getByRole("link", { name: "the events page" })).toHaveAttribute("href", "/events");
    expect(screen.getByRole("link", { name: "https://example.org" })).toHaveAttribute("href", "https://example.org/");
  });

  it("keeps line breaks within a paragraph", () => {
    const { container } = render(<NewsBody source={"St Mary's Hall\nChurch Lane"} />);
    expect(container.querySelectorAll("p")).toHaveLength(1);
    expect(container.querySelectorAll("p br")).toHaveLength(1);
  });

  it("prints HTML a writer types as the characters they typed", () => {
    const hostile = [
      "<script>window.pwned = true</script>",
      '<img src=x onerror="window.pwned = true">',
      "<b>not bold</b>",
    ].join("\n\n");
    const { container } = render(<NewsBody source={hostile} />);

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container).toHaveTextContent("<script>window.pwned = true</script>");
    expect(container).toHaveTextContent("<b>not bold</b>");
    expect((window as unknown as { pwned?: boolean }).pwned).toBeUndefined();
  });

  it("makes no link or picture from an address a browser would run", () => {
    const { container } = render(
      <NewsBody
        source={[
          "[one](javascript:alert(1))",
          "[two](JaVaScRiPt:alert(1))",
          "[three](java\tscript:alert(1))",
          "[four](data:text/html,<script>alert(1)</script>)",
          "![five](javascript:alert(1))",
          "![six](data:image/svg+xml,<svg onload=alert(1)>)",
        ].join("\n\n")}
      />,
    );

    expect(container.querySelectorAll("a")).toHaveLength(0);
    expect(container.querySelectorAll("img")).toHaveLength(0);
    for (const element of container.querySelectorAll("*")) {
      for (const attribute of element.attributes) {
        expect(attribute.value.toLowerCase()).not.toMatch(/^\s*(javascript|data|vbscript):/);
      }
    }
    // The words are still there, so the sentence reads.
    expect(container).toHaveTextContent("one");
    expect(container).toHaveTextContent("four");
  });

  it("renders nothing for an empty post", () => {
    const { container } = render(<NewsBody source="" />);
    expect(container.firstElementChild?.children).toHaveLength(0);
  });
});
