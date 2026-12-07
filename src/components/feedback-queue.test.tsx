import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FeedbackQueue } from "./feedback-queue";

/**
 * The queue as whoever deals with it meets it: what came with a report, and
 * the one thing easy to get wrong — that a status button and the reply in the
 * box go together, so the reporter gets one message rather than two.
 */

const base = {
  source: "ERROR_PAGE",
  reporter: "Margaret",
  canReply: true,
  askers: 1,
  createdAt: "2026-11-30T10:00:00.000Z",
  path: "/videos/advent",
  errorDigest: "2793384621",
  errorMessage: null,
  device: "Safari on iPhone",
  userAgent: "Mozilla/5.0 (iPhone…)",
  installed: true,
  online: true,
  locale: "en",
  pageVersion: "aaaaaaa1111",
  serverVersion: "bbbbbbb2222",
  olderBuild: true,
  reply: null,
  repliedAt: null,
  note: null,
  handledByEmail: null,
  duplicates: [],
};

const problem = { ...base, id: "p1", kind: "PROBLEM", status: "NEW", body: "The video won't play" };
const fromVisitor = {
  ...base,
  id: "p2",
  kind: "PROBLEM",
  status: "NEW",
  body: "Page is blank",
  reporter: null,
  canReply: false,
  duplicates: [
    { id: "p3", body: "Same here", reporter: "Tom", createdAt: base.createdAt, path: null, device: "Chrome on Android" },
  ],
  askers: 2,
};

function stubApi(items: unknown[]) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (!init || init.method === undefined) return { ok: true, json: async () => ({ items }) } as Response;
    return { ok: true, json: async () => ({ ok: true, notified: 1 }) } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const patches = (fetchMock: ReturnType<typeof stubApi>) =>
  fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")
    .map(([url, init]) => ({ url, body: JSON.parse(String((init as RequestInit).body)) }));

describe("FeedbackQueue", () => {
  it("shows what came with a problem, in words, and warns of an older build", async () => {
    const user = userEvent.setup();
    stubApi([problem]);
    render(<FeedbackQueue />);

    await user.click(await screen.findByText("What came with it"));
    expect(screen.getByText("Safari on iPhone")).toBeInTheDocument();
    expect(screen.getByText("The installed app")).toBeInTheDocument();
    expect(screen.getByText("2793384621")).toBeInTheDocument();
    expect(screen.getByText(/older build than the one now running/)).toBeInTheDocument();
  });

  it("sends the reply with the status, as one change", async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi([problem]);
    render(<FeedbackQueue />);

    await user.type(await screen.findByLabelText("Reply"), "Fixed in today's update.");
    await user.click(screen.getByRole("button", { name: "Mark fixed" }));

    expect(patches(fetchMock)).toEqual([
      { url: "/api/admin/feedback/p1", body: { status: "DONE", reply: "Fixed in today's update." } },
    ]);
    expect(await screen.findByRole("status")).toHaveTextContent("they've been told");
  });

  it("words its buttons for an idea", async () => {
    stubApi([{ ...problem, id: "i1", kind: "IDEA", body: "Hymn numbers please" }]);
    render(<FeedbackQueue />);
    expect(await screen.findByRole("button", { name: "Plan it" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark done" })).toBeInTheDocument();
  });

  it("says who else said it, counts them, and can put one back", async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi([fromVisitor]);
    render(<FeedbackQueue />);

    expect(await screen.findByText("2 people")).toBeInTheDocument();
    const others = screen.getByText(/The same from 1 more/).parentElement!;
    expect(within(others).getByText("Same here")).toBeInTheDocument();
    await user.click(within(others).getByRole("button", { name: "Not the same" }));
    expect(patches(fetchMock)).toEqual([{ url: "/api/admin/feedback/p3", body: { duplicateOfId: null } }]);
  });

  it("doesn't offer a reply to somebody who can't receive one", async () => {
    stubApi([{ ...problem, reporter: null, canReply: false }]);
    render(<FeedbackQueue />);
    expect(await screen.findByLabelText("Reply")).toBeDisabled();
    expect(screen.getByText(/From a visitor — there's nobody to reply to/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send reply only" })).toBeNull();
  });

  it("says when there is nothing waiting, rather than showing an empty list", async () => {
    stubApi([]);
    render(<FeedbackQueue />);
    expect(await screen.findByText(/Nothing waiting/)).toBeInTheDocument();
  });
});
