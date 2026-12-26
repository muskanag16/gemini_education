import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "../../client/src/App";
import { MicButton } from "../../client/src/components/MicButton";
import { ApiError, type SimulationApi } from "../../client/src/services/api";
import type { Feedback, TurnResponse } from "../../client/src/types";
import { FakeVoice } from "./fakeVoice";

beforeAll(() => {
  // jsdom has no layout, so nothing ever resizes.
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  // jsdom does not implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(cleanup);

const reply = (text: string): TurnResponse => ({
  status: "active",
  safety: { level: "none" },
  reply: { id: text, text, mood: "unsure" },
});

function fakeApi(overrides: Partial<SimulationApi> = {}): SimulationApi {
  return {
    start: async () => ({ sessionId: "s1", mode: "live", openingMessage: { id: "o", text: "Who's there?", mood: "unsure" } }),
    sendMessage: async () => reply("Oh, hello dear."),
    pause: async () => ({ message: "Take a break. Speak with your trainer." }),
    resume: async () => {},
    end: async () => ({ kind: "insufficient", message: "Not enough conversation." }),
    ...overrides,
  };
}

async function begin(api: SimulationApi) {
  const user = userEvent.setup();
  render(<App api={api} voice={new FakeVoice()} />);
  await user.click(screen.getByRole("button", { name: /start simulation/i }));
  await screen.findByText("Who's there?");
  return user;
}

const say = (user: ReturnType<typeof userEvent.setup>, text: string) =>
  user.type(screen.getByLabelText(/type what you would say/i), `${text}{Enter}`);

describe("simulation screens", () => {
  it("shows both sides of the conversation, then feedback, then a fresh start", async () => {
    const user = await begin(fakeApi());
    await say(user, "Good morning");
    expect(await screen.findByText("Oh, hello dear.")).toBeTruthy();
    expect(screen.getByText("Good morning")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "End simulation" }));
    await user.click(screen.getByRole("button", { name: /end and see feedback/i }));
    expect(await screen.findByText("Not enough conversation.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Start again" }));
    await user.click(screen.getByRole("button", { name: /start simulation/i }));
    await screen.findByText("Who's there?");
    expect(screen.queryByText("Good morning")).toBeNull();
  });

  it("blocks a second message while Margaret is replying", async () => {
    const sendMessage = vi.fn(() => new Promise<TurnResponse>(() => {}));
    const user = await begin(fakeApi({ sendMessage }));
    await say(user, "Hello");
    await say(user, "Hello again");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("retries a failed message with the same ID", async () => {
    const sendMessage = vi
      .fn<SimulationApi["sendMessage"]>()
      .mockRejectedValueOnce(new ApiError("Margaret can't answer right now.", "AI_UNAVAILABLE", true))
      .mockResolvedValueOnce(reply("There you are."));
    const user = await begin(fakeApi({ sendMessage }));
    await say(user, "Hello");
    expect((await screen.findByRole("alert")).textContent).toContain("can't answer right now");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("There you are.");
    expect(sendMessage.mock.calls[1]?.[1]).toEqual(sendMessage.mock.calls[0]?.[1]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getAllByText("Hello")).toHaveLength(1);
  });

  it("pauses on distress and resumes only when asked", async () => {
    const sendMessage = async (): Promise<TurnResponse> => ({
      status: "paused",
      safety: { level: "distress", message: "Please speak with your trainer." },
      reply: null,
    });
    const user = await begin(fakeApi({ sendMessage }));
    await say(user, "I can't handle this");
    expect(await screen.findByText("Please speak with your trainer.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /continue when/i }));
    await waitFor(() => expect(screen.queryByText("Simulation paused")).toBeNull());
  });

  it("does not offer to continue after a crisis", async () => {
    const sendMessage = async (): Promise<TurnResponse> => ({
      status: "paused",
      safety: { level: "crisis", message: "Please get help now." },
      reply: null,
    });
    const user = await begin(fakeApi({ sendMessage }));
    await say(user, "test");
    await screen.findByText("Please get help now.");
    expect(screen.queryByRole("button", { name: /continue when/i })).toBeNull();
  });

  it("drops a late reply when the student takes a break", async () => {
    let finish: (value: TurnResponse) => void = () => {};
    const sendMessage = () => new Promise<TurnResponse>((resolve) => (finish = resolve));
    const user = await begin(fakeApi({ sendMessage }));
    await say(user, "Hello");
    await user.click(screen.getByRole("button", { name: "I need a break" }));
    await screen.findByText("Simulation paused");
    finish(reply("Too late"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("Too late")).toBeNull();
    // The unanswered message must stay answerable after resuming.
    await user.click(screen.getByRole("button", { name: /continue when/i }));
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });

  const report: Feedback = {
    kind: "report",
    overall: 88,
    communication: { score: 75, summary: "You were clear.", evidence: [{ quote: "Good morning", comment: "A warm start." }] },
    consent: { score: null, summary: "Care was not discussed.", evidence: [] },
    dignity: { score: 100, summary: "You were kind.", evidence: [] },
    strengths: [],
    improvements: ["Say why you came."],
    recommendation: "Knock first.",
  };
  const endSession = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("button", { name: "End simulation" }));
    await user.click(screen.getByRole("button", { name: /end and see feedback/i }));
  };

  it("shows the report, including an area that could not be scored", async () => {
    const user = await begin(fakeApi({ end: async () => report }));
    await endSession(user);
    for (const text of ["88", "75", "Not scored", "A warm start.", "Say why you came.", "Knock first."]) {
      expect(await screen.findByText(text)).toBeTruthy();
    }
    expect(screen.queryByText("What went well")).toBeNull();
  });

  it("offers only the feedback again when preparing it failed", async () => {
    const end = vi
      .fn<SimulationApi["end"]>()
      .mockRejectedValueOnce(new ApiError("Your feedback couldn't be prepared.", "AI_UNAVAILABLE", true))
      .mockResolvedValueOnce(report);
    const user = await begin(fakeApi({ end }));
    await endSession(user);
    expect((await screen.findByRole("alert")).textContent).toContain("couldn't be prepared");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "I need a break" }).disabled).toBe(true);
    expect(screen.queryByLabelText(/type what you would say/i)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Get my feedback" }));
    expect(await screen.findByText("Knock first.")).toBeTruthy();
  });

  const expired = new ApiError("This session has expired. Please start a new simulation.", "SESSION_NOT_FOUND", false);

  it("offers a fresh start when the session has expired", async () => {
    const user = await begin(fakeApi({ sendMessage: () => Promise.reject(expired) }));
    await say(user, "Hello");
    expect((await screen.findByRole("alert")).textContent).toContain("expired");
    expect(screen.queryByRole("button", { name: "Get my feedback" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Start again" }));
    expect(screen.getByRole("button", { name: /start simulation/i })).toBeTruthy();
  });

  it("keeps the crisis message in view even if the session has expired", async () => {
    const sendMessage = async (): Promise<TurnResponse> => ({
      status: "paused",
      safety: { level: "crisis", message: "Please get help now." },
      reply: null,
    });
    const user = await begin(fakeApi({ sendMessage, end: () => Promise.reject(expired) }));
    await say(user, "test");
    await user.click(await screen.findByRole("button", { name: "End the session" }));
    expect(await screen.findByRole("heading", { name: "Session ended" })).toBeTruthy();
    expect(screen.getByText("Please get help now.")).toBeTruthy();
  });
});

describe("MicButton", () => {
  it.each([
    ["idle", /tap to speak/i],
    ["listening", /listening/i],
    ["speaking", /margaret is speaking/i],
    ["unavailable", /type below/i],
  ] as const)("announces the %s state", (status, label) => {
    render(<MicButton status={status} onClick={() => {}} />);
    expect(screen.getByRole("status").textContent).toMatch(label);
  });
});
