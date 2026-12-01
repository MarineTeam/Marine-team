import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ErrorScreen, describeError } from "./error-screen";
import { FeedbackProvider, type FeedbackChrome } from "./feedback-context";
import { en } from "@/lib/i18n/en";

/**
 * The error screen as somebody meets it: a way out, and — when "Tell us" is
 * on — a report they choose to send, carrying what they couldn't describe.
 */

function serverError(): Error {
  // What a Server Component error looks like by the time it reaches the
  // browser in production: a generic message and a digest.
  return Object.assign(new Error("An error occurred in the Server Components render."), { digest: "2793384621" });
}

async function renderWith(chrome: FeedbackChrome | null, error: unknown = serverError(), retry = vi.fn()) {
  const ui = <ErrorScreen error={error} retry={retry} />;
  // Mounted inside act so the provider's promise resolves before assertions.
  await act(async () => {
    render(chrome ? <FeedbackProvider value={Promise.resolve(chrome)}>{ui}</FeedbackProvider> : ui);
  });
  return retry;
}

function stubFetch(ok = true) {
  const fetchMock = vi.fn(async () => ({ ok, json: async () => ({}) }) as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const on: FeedbackChrome = { enabled: true, t: en.feedback };

describe("ErrorScreen", () => {
  it("offers a way out, and tries again when asked", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    const retry = await renderWith(null);
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("has no report box outside the app's frame, where it can't know whether Tell us is on", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await renderWith(null);
    expect(screen.queryByRole("button", { name: "Send report" })).toBeNull();
  });

  it("has no report box when Tell us is switched off", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await renderWith({ enabled: false, t: en.feedback });
    expect(screen.queryByRole("button", { name: "Send report" })).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("sends nothing until somebody presses Send", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = stubFetch();
    await renderWith(on);
    expect(screen.getByRole("button", { name: "Send report" })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the error's id, the page and what they typed, and says it has", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    const fetchMock = stubFetch();
    window.history.pushState({}, "", "/videos/advent?t=30");
    await renderWith(on);

    await user.type(screen.getByLabelText(/Tell us what you were doing/), "Pressed play");
    await user.click(screen.getByRole("button", { name: "Send report" }));

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/feedback");
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({
      kind: "PROBLEM",
      source: "ERROR_PAGE",
      body: "Pressed play",
      path: "/videos/advent",
      errorDigest: "2793384621",
      errorMessage: "Error: An error occurred in the Server Components render.",
    });
    // The query string never leaves the page; the path is all that's sent.
    expect(JSON.stringify(sent)).not.toContain("t=30");
    expect(await screen.findByRole("status")).toHaveTextContent("It's been sent");
  });

  it("can be sent with nothing typed, since the details are the report", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    const fetchMock = stubFetch();
    await renderWith(on);
    await user.click(screen.getByRole("button", { name: "Send report" }));
    expect(JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)).body).toBe("");
  });

  it("says so when the report couldn't be sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    stubFetch(false);
    await renderWith(on);
    await user.click(screen.getByRole("button", { name: "Send report" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't send that");
  });

  it("is in the reader's language", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { es } = await import("@/lib/i18n/es");
    await renderWith({ enabled: true, t: es.feedback });
    expect(screen.getByRole("heading", { name: "Algo salió mal" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar informe" })).toBeInTheDocument();
  });
});

describe("describeError", () => {
  it("reads a digest and message from an Error", () => {
    expect(describeError(serverError())).toEqual({
      digest: "2793384621",
      message: "Error: An error occurred in the Server Components render.",
    });
  });

  it("copes with something thrown that isn't an Error", () => {
    expect(describeError("boom")).toEqual({ digest: null, message: "boom" });
    expect(describeError(undefined)).toEqual({ digest: null, message: null });
    expect(describeError(new TypeError("x is undefined"))).toEqual({ digest: null, message: "TypeError: x is undefined" });
  });
});
