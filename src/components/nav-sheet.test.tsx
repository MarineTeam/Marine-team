import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NavSheet } from "./nav-sheet";

/**
 * The menu's "Tell us" row — the only way to it in the installed app, which
 * has no footer. It has to carry the page it was opened on, and never the
 * secret part of that page's address.
 */

let pathname = "/videos/advent";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

function renderMenu(tellUs: { label: string; hint: string } | null) {
  return render(
    <NavSheet
      sections={[{ label: null, items: [{ href: "/", label: "Home", icon: "home", exact: true }] }]}
      account={null}
      unauthorized={false}
      unreadCount={0}
      showPushToggle={false}
      tellUs={tellUs}
    />,
  );
}

const english = { label: "Tell us", hint: "Something not working, or an idea?" };

describe("NavSheet's Tell us row", () => {
  it("is in the menu, carrying the page it was opened on", async () => {
    const user = userEvent.setup();
    pathname = "/videos/advent";
    renderMenu(english);
    await user.click(screen.getByRole("button", { name: "Open menu" }));

    const link = screen.getByRole("link", { name: "Tell us" });
    expect(link).toHaveAttribute("href", "/feedback?from=%2Fvideos%2Fadvent");
    expect(link).toHaveTextContent("Something not working, or an idea?");
  });

  it("never puts a token from the address into the link", async () => {
    const user = userEvent.setup();
    pathname = "/share/unlock/Abc123SecretShareToken";
    renderMenu(english);
    await user.click(screen.getByRole("button", { name: "Open menu" }));

    const href = screen.getByRole("link", { name: "Tell us" }).getAttribute("href")!;
    expect(href).not.toContain("Abc123SecretShareToken");
    expect(decodeURIComponent(href)).toBe("/feedback?from=/share/unlock/[token]");
  });

  it("doesn't point at itself when opened on the Tell us page", async () => {
    const user = userEvent.setup();
    pathname = "/feedback";
    renderMenu(english);
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getByRole("link", { name: "Tell us" })).toHaveAttribute("href", "/feedback");
  });

  it("isn't there when Tell us is switched off", async () => {
    const user = userEvent.setup();
    renderMenu(null);
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Tell us" })).toBeNull();
  });
});
