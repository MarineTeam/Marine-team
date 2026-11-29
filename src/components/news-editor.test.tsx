import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NewsEditor, forInput, type EditableNewsPost } from "./news-editor";

/**
 * The editor's decisions, as a writer meets them.
 *
 * The rules (lib/news.ts) are tested on their own; what only a rendered editor
 * shows is whether it *offers* the right thing — the notify box on the save
 * that puts a post up and nowhere else, a button that says what it will do —
 * and whether it sends the date only when somebody changed it, which is the
 * difference between fixing a typo and moving a post to the top of the list.
 */

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const HOUR = 60 * 60 * 1000;

const draft: EditableNewsPost = {
  id: "post1",
  slug: "christmas",
  title: "Christmas services",
  summary: null,
  body: "Join us for **carols**.",
  coverImageUrl: null,
  byline: "The office",
  published: false,
  publishedAt: null,
  memberOnly: false,
  pinned: false,
  notifiedAt: null,
};

const live: EditableNewsPost = {
  ...draft,
  published: true,
  publishedAt: new Date(Date.now() - 24 * HOUR).toISOString(),
  notifiedAt: new Date(Date.now() - 24 * HOUR).toISOString(),
};

/** Stubs fetch, answering the PATCH with the post as sent, and returns the spy to read requests from. */
function stubSave(extra: Record<string, unknown> = {}) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    const sent = JSON.parse(String(init?.body ?? "{}"));
    return {
      ok: true,
      json: async () => ({
        post: {
          ...draft,
          ...sent,
          publishedAt: sent.published ? (sent.publishedAt ?? new Date().toISOString()) : null,
          notifiedAt: null,
        },
        notified: Boolean(sent.notify),
        notice: null,
        ...extra,
      }),
    } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const sentBody = (fetchMock: ReturnType<typeof stubSave>) =>
  JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));

function renderEditor(post: EditableNewsPost, flags = { pluginOn: true, notificationsOn: true }) {
  return render(<NewsEditor post={post} {...flags} />);
}

describe("NewsEditor", () => {
  it("offers to tell members on the save that publishes a draft, and says it will publish", async () => {
    const user = userEvent.setup();
    const fetchMock = stubSave();
    renderEditor(draft);

    expect(screen.queryByLabelText(/Tell members/)).toBeNull();
    expect(screen.getByRole("button", { name: "Save draft" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("Published"));
    expect(screen.getByLabelText(/Tell members/)).toBeChecked();

    await user.click(screen.getByRole("button", { name: "Publish now" }));
    const body = sentBody(fetchMock);
    expect(body.published).toBe(true);
    expect(body.notify).toBe(true);
    // No date was chosen, so none is sent: the server dates it now.
    expect(body).not.toHaveProperty("publishedAt");
    expect(await screen.findByRole("status")).toHaveTextContent("Published, and members have been told.");
  });

  it("sends notify: false when the writer unticks it", async () => {
    const user = userEvent.setup();
    const fetchMock = stubSave();
    renderEditor(draft);

    await user.click(screen.getByLabelText("Published"));
    await user.click(screen.getByLabelText(/Tell members/));
    await user.click(screen.getByRole("button", { name: "Publish now" }));
    expect(sentBody(fetchMock).notify).toBe(false);
  });

  it("schedules a post with a date still to come, and doesn't offer a notification it can't send on time", async () => {
    const user = userEvent.setup();
    const fetchMock = stubSave();
    const { container } = renderEditor(draft);

    await user.click(screen.getByLabelText("Published"));
    const date = container.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    const tomorrow = forInput(new Date(Date.now() + 24 * HOUR).toISOString());
    await user.type(date, tomorrow);

    expect(screen.queryByLabelText(/Tell members/)).toBeNull();
    expect(screen.getByText(/nobody is notified when a scheduled post goes up/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Schedule" }));
    const body = sentBody(fetchMock);
    expect(body).not.toHaveProperty("notify");
    expect(new Date(body.publishedAt).getTime()).toBe(new Date(tomorrow).getTime());
  });

  it("leaves a live post's date alone when only its words change", async () => {
    const user = userEvent.setup();
    const fetchMock = stubSave();
    renderEditor(live);

    await user.type(screen.getByLabelText("Title"), " (updated)");
    expect(screen.queryByLabelText(/Tell members/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const body = sentBody(fetchMock);
    expect(body.title).toBe("Christmas services (updated)");
    expect(body).not.toHaveProperty("publishedAt");
    expect(body).not.toHaveProperty("notify");
  });

  it("calls taking a live post down what it is, and asks first", async () => {
    const user = userEvent.setup();
    const fetchMock = stubSave();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderEditor(live);

    await user.click(screen.getByLabelText("Draft"));
    await user.click(screen.getByRole("button", { name: "Take down" }));
    expect(confirm).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("warns before publishing that nobody can be told while notifications are off", async () => {
    const user = userEvent.setup();
    renderEditor(draft, { pluginOn: true, notificationsOn: false });
    await user.click(screen.getByLabelText("Published"));
    expect(screen.getByText(/Notifications plugin is off/)).toBeInTheDocument();
  });

  it("shows what the server says when a notification wasn't sent", async () => {
    const user = userEvent.setup();
    stubSave({ notified: false, notice: "Nobody was notified: the News plugin is switched off." });
    renderEditor(draft, { pluginOn: false, notificationsOn: true });

    await user.click(screen.getByLabelText("Published"));
    await user.click(screen.getByRole("button", { name: "Publish now" }));
    expect(await screen.findByRole("status")).toHaveTextContent("the News plugin is switched off");
  });

  it("previews the post with the same formatting readers will see", async () => {
    const user = userEvent.setup();
    renderEditor(draft);
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    const preview = screen.getByLabelText("Preview");
    expect(preview.querySelector("strong")).toHaveTextContent("carols");
    expect(preview).toHaveTextContent("Not published yet");
  });

  it("refuses a cover picture from somewhere a page can't safely load one", async () => {
    const user = userEvent.setup();
    renderEditor(draft);
    await user.type(screen.getByPlaceholderText("https://…"), "javascript:alert(1)");
    expect(screen.getByText(/must start with https:\/\//)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
  });
});
