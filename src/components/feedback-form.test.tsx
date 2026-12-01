import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FeedbackForm } from "./feedback-form";
import { en } from "@/lib/i18n/en";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

function stubFetch(status = 201, body: Record<string, unknown> = { id: "f1", answerable: true }) {
  const fetchMock = vi.fn(async () => ({ ok: status < 300, status, json: async () => body }) as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const sentBody = (fetchMock: ReturnType<typeof stubFetch>) =>
  JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));

function renderForm(props: Partial<Parameters<typeof FeedbackForm>[0]> = {}) {
  return render(
    <FeedbackForm t={en.feedback} signedIn fromPath="/videos/advent" defaultKind="PROBLEM" {...props} />,
  );
}

describe("FeedbackForm", () => {
  it("says what goes with a problem before it is sent, and sends it", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch();
    renderForm();

    expect(screen.getByText("The page you were on: /videos/advent")).toBeInTheDocument();
    expect(screen.getByText(/We'll also send the page you were on/)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/What happened/), "The video won't play");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(sentBody(fetchMock)).toMatchObject({
      kind: "PROBLEM",
      source: "FORM",
      body: "The video won't play",
      path: "/videos/advent",
    });
    expect(sentBody(fetchMock)).toHaveProperty("online");
    expect(await screen.findByRole("status")).toHaveTextContent("You'll hear back here");
    expect(refresh).toHaveBeenCalled();
    // Cleared, ready for the next thing.
    expect(screen.getByLabelText(/What happened/)).toHaveValue("");
  });

  it("sends an idea as its words and nothing else", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch();
    renderForm();

    await user.click(screen.getByText("I wish it could…"));
    expect(screen.queryByText(/We'll also send the page/)).toBeNull();
    await user.type(screen.getByLabelText(/What would you like it to do/), "Show the hymn numbers");
    await user.click(screen.getByRole("button", { name: "Send" }));

    const body = sentBody(fetchMock);
    expect(body).toEqual({ kind: "IDEA", source: "FORM", body: "Show the hymn numbers" });
  });

  it("starts on an idea when the link asked for one", () => {
    renderForm({ defaultKind: "IDEA" });
    expect(screen.getByLabelText(/What would you like it to do/)).toBeInTheDocument();
  });

  it("tells a visitor that signing in is how they'd hear back", async () => {
    const user = userEvent.setup();
    stubFetch(201, { id: "f1", answerable: false });
    renderForm({ signedIn: false });
    expect(screen.getByText(/Sign in first/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/What happened/), "Broken");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Thank you — it's with us.");
    expect(screen.getByRole("status")).not.toHaveTextContent("inbox");
  });

  it("won't send nothing", () => {
    renderForm();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("passes on the server's sentence when it is being sent too fast", async () => {
    const user = userEvent.setup();
    stubFetch(429, { error: "You're doing that too fast. Try again in a moment." });
    renderForm();
    await user.type(screen.getByLabelText(/What happened/), "Again");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("too fast");
    // What they typed is kept, so they can send it in a moment.
    expect(screen.getByLabelText(/What happened/)).toHaveValue("Again");
  });
});
