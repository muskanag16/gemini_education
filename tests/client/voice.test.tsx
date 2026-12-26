import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../client/src/App";
import type { SimulationApi } from "../../client/src/services/api";
import { createBrowserSpeechToText } from "../../client/src/services/voice/browserSpeechToText";
import { chooseVoice, splitSentences, voiceFor } from "../../client/src/services/voice/browserTextToSpeech";
import { createPaceMeter } from "../../client/src/services/voice/paceMeter";
import { FakeVoice } from "./fakeVoice";

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(cleanup);

describe("voice conversation", () => {
  const sendMessage = vi.fn<SimulationApi["sendMessage"]>();
  const api: SimulationApi = {
    start: async () => ({ sessionId: "s1", mode: "live", openingMessage: { id: "o", text: "Who's there?", mood: "unsure" } }),
    sendMessage,
    pause: async () => ({ message: "Take a break." }),
    resume: async () => {},
    end: async () => ({ kind: "insufficient", message: "Not enough." }),
  };

  beforeEach(() => {
    sendMessage.mockReset();
    sendMessage.mockResolvedValue({ status: "active", safety: { level: "none" }, reply: { id: "r1", text: "Hello dear.", mood: "content" } });
  });

  async function begin(voice = new FakeVoice()) {
    const user = userEvent.setup();
    render(<App api={api} voice={voice} />);
    await user.click(screen.getByRole("button", { name: /start simulation/i }));
    await screen.findByText("Who's there?");
    return { user, voice, mic: () => screen.getByRole("button", { name: /speak to margaret|finish speaking/i }) };
  }

  it("goes from voice to voice", async () => {
    const { user, voice, mic } = await begin();
    expect(voice.spoken).toEqual(["Who's there?"]);
    await screen.findByText(/margaret is speaking/i);
    act(() => voice.finishLine());
    await screen.findByText("Tap to speak");

    await user.click(mic());
    screen.getByText(/listening/i);
    act(() => voice.mic?.onText("Good morning"));
    screen.getByText("Good morning");
    await user.click(mic());
    expect(voice.stops).toBe(1);
    act(() => voice.mic?.onDone("Good morning Margaret"));

    await screen.findByText("Hello dear.");
    expect(sendMessage.mock.calls[0]?.[1]).toMatchObject({
      text: "Good morning Margaret",
      voice: { wordsPerMinute: null, interruptedMargaret: false },
    });
    expect(voice.spoken).toEqual(["Who's there?", "Hello dear."]);
  });

  it("silences Margaret before opening the microphone", async () => {
    const { user, voice, mic } = await begin();
    expect(voice.talking).toBe(true);
    await user.click(mic());
    expect(voice.mic).not.toBeNull();
    expect(voice.talking).toBe(false);
    act(() => voice.mic?.onDone("Excuse me"));
    await screen.findByText("Hello dear.");
    expect(sendMessage.mock.calls[0]?.[1].voice?.interruptedMargaret).toBe(true);
  });

  it("closes the microphone and changes speaker when the student takes a break", async () => {
    const { user, voice, mic } = await begin();
    await user.click(mic());
    await user.click(screen.getByRole("button", { name: "I need a break" }));
    await screen.findByText("Simulation paused");
    expect(voice.speakers.at(-1)).toBe("guide");
    expect(voice.mic).toBeNull();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("steps out of character aloud when the student is distressed", async () => {
    sendMessage.mockResolvedValue({ status: "paused", safety: { level: "distress", message: "Please speak with your trainer." }, reply: null });
    const { user, voice, mic } = await begin();
    await user.click(mic());
    act(() => voice.mic?.onDone("I can't handle this"));
    await screen.findByText("Simulation paused");
    expect([voice.spoken.at(-1), voice.speakers.at(-1)]).toEqual(["Please speak with your trainer.", "guide"]);
    await user.click(screen.getByRole("button", { name: /continue when/i }));
    await waitFor(() => expect(voice.speakers.at(-1)).toBe("margaret"));
  });

  it.each([
    ["permission-denied", /microphone is blocked/i],
    ["no-microphone", /no microphone was found/i],
    ["no-speech", /didn't hear anything/i],
    ["network", /couldn't connect/i],
  ] as const)("explains %s and lets the student try again", async (code, message) => {
    const { user, voice, mic } = await begin();
    await user.click(mic());
    act(() => voice.mic?.onError(code));
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
    await user.click(mic());
    expect(screen.queryByRole("alert")).toBeNull();
    screen.getByText(/listening/i);
  });

  it("mutes Margaret but still shows her words", async () => {
    const { user, voice } = await begin();
    await user.click(screen.getByRole("button", { name: "Mute Margaret" }));
    expect(voice.talking).toBe(false);
    await user.type(screen.getByLabelText(/type what you would say/i), "Hello{Enter}");
    await screen.findByText("Hello dear.");
    expect(voice.spoken).toEqual(["Who's there?"]);
  });

  it("falls back to typing when the browser cannot listen", async () => {
    const { user, mic } = await begin(FakeVoice.unsupported());
    expect((mic() as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText(/type what you would say/i), "Hello{Enter}");
    await waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(1));
  });
});

describe("browser speech recognition", () => {
  class FakeRecognition {
    static last: FakeRecognition;
    continuous = false;
    onresult: (e: unknown) => void = () => {};
    onerror: (e: unknown) => void = () => {};
    onend: () => void = () => {};
    start = vi.fn();
    stop = vi.fn();
    abort = vi.fn();
    constructor() {
      FakeRecognition.last = this;
    }
  }
  const listen = () => {
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    const handlers = { onText: vi.fn(), onDone: vi.fn(), onError: vi.fn() };
    const listening = createBrowserSpeechToText().listen(handlers);
    return { handlers, listening, recognition: FakeRecognition.last };
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("joins phrases and delivers them once", () => {
    const { handlers, recognition } = listen();
    recognition.onresult({ results: [[{ transcript: "Good morning" }], [{ transcript: " how are you" }]] });
    recognition.onend();
    recognition.onend();
    expect(handlers.onDone.mock.calls).toEqual([["Good morning how are you"]]);
  });

  it("reports silence and denied permission", () => {
    const silent = listen();
    silent.recognition.onend();
    expect(silent.handlers.onError).toHaveBeenCalledWith("no-speech");
    const denied = listen();
    denied.recognition.onerror({ error: "not-allowed" });
    denied.recognition.onend();
    expect(denied.handlers.onError.mock.calls).toEqual([["permission-denied"]]);
  });

  it("delivers nothing after being aborted", () => {
    const { handlers, listening, recognition } = listen();
    recognition.onresult({ results: [[{ transcript: "Hello" }]] });
    listening.abort();
    recognition.onend();
    expect(handlers.onDone).not.toHaveBeenCalled();
    expect(handlers.onError).not.toHaveBeenCalled();
  });

  it("does not hang if the speech service stalls after stopping", () => {
    vi.useFakeTimers();
    const { handlers, listening, recognition } = listen();
    recognition.onresult({ results: [[{ transcript: "Hello" }]] });
    listening.stop();
    vi.advanceTimersByTime(3000);
    expect(handlers.onDone).toHaveBeenCalledWith("Hello");
  });

  it("is reported as unsupported when missing", () => {
    expect(createBrowserSpeechToText().supported).toBe(false);
  });
});

describe("pace meter", () => {
  const measure = (steps: [number, number][]) => {
    let now = 0;
    const meter = createPaceMeter(() => now);
    for (const [at, words] of steps) {
      now = at;
      meter.hear(Array(words).fill("word").join(" "));
    }
    return meter.wordsPerMinute();
  };
  it("measures words per minute between the first and last words heard", () => {
    expect(measure([[5000, 2], [7000, 7], [9000, 12]])).toBe(150);
    expect(measure([[0, 2], [3000, 17]])).toBe(300);
  });
  it("gives no figure for short messages, where it would be a guess", () => {
    expect(measure([])).toBeNull();
    expect(measure([[0, 1], [500, 6]])).toBeNull();
  });
});

describe("Margaret's voice", () => {
  const voices = [
    { name: "Microsoft David", lang: "en-US" },
    { name: "Google français", lang: "fr-FR" },
    { name: "Microsoft Zira", lang: "en-US" },
    { name: "Google UK English Male", lang: "en-GB" },
    { name: "Google UK English Female", lang: "en-GB" },
  ];
  it("prefers a British woman's voice, then a female one", () => {
    expect(chooseVoice(voices)?.name).toBe("Google UK English Female");
    expect(chooseVoice(voices.slice(0, 3))?.name).toBe("Microsoft Zira");
    expect(chooseVoice([])).toBeUndefined();
  });
  it("gives the guide a different voice when there is one", () => {
    expect(voiceFor("guide", voices)?.name).toBe("Google UK English Male");
    expect(voiceFor("guide", voices.slice(2, 3))?.name).toBe("Microsoft Zira");
  });
  it("splits speech into sentences without losing words", () => {
    expect(splitSentences("Oh, hello! Is it cold… I think so")).toEqual(["Oh, hello!", "Is it cold…", "I think so"]);
  });
});
