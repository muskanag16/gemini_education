import type { ListenHandlers, Listening, SpeechErrorCode, SpeechToText } from "./types";

// The Web Speech recognition API is missing from TypeScript's DOM types.
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionConstructor = new () => Recognition;

const ERRORS: Record<string, SpeechErrorCode> = {
  "not-allowed": "permission-denied",
  "service-not-allowed": "permission-denied",
  "audio-capture": "no-microphone",
  "no-speech": "no-speech",
  network: "network",
};

/** Matches the server's message limit. */
const MAX_LENGTH = 1000;
const STOP_GRACE_MS = 3000;

export function createBrowserSpeechToText(lang = "en-GB"): SpeechToText {
  const scope = window as unknown as Record<string, RecognitionConstructor | undefined>;
  const Recognition = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;

  return {
    supported: Recognition !== undefined,
    listen(handlers) {
      if (!Recognition) throw new Error("Speech recognition is not supported");
      return listenWith(new Recognition(), lang, handlers);
    },
  };
}

function listenWith(recognition: Recognition, lang: string, handlers: ListenHandlers): Listening {
  let text = "";
  let finished = false;
  let stopTimer: ReturnType<typeof setTimeout> | undefined;

  const finish = (deliver: () => void) => {
    if (finished) return;
    finished = true;
    clearTimeout(stopTimer);
    recognition.abort();
    deliver();
  };
  const done = () => finish(() => (text ? handlers.onDone(text) : handlers.onError("no-speech")));

  recognition.lang = lang;
  // Keeps listening through pauses, so slow or careful speakers are not cut off.
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onresult = ({ results }) => {
    if (finished) return;
    text = Array.from(results, (result) => result[0]?.transcript.trim() ?? "")
      .filter(Boolean)
      .join(" ")
      .slice(0, MAX_LENGTH);
    handlers.onText(text);
    if (text.length === MAX_LENGTH) done();
  };
  recognition.onerror = ({ error }) => {
    // Silence after some speech is a normal ending, not an error.
    if (error === "no-speech" && text) return;
    finish(() => handlers.onError(ERRORS[error] ?? "unknown"));
  };
  recognition.onend = done;
  recognition.start();

  return {
    stop() {
      recognition.stop();
      // Some browsers never report the end if the speech service stalls.
      stopTimer = setTimeout(done, STOP_GRACE_MS);
    },
    abort: () => finish(() => {}),
  };
}
