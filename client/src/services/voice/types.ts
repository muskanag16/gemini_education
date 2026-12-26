export type SpeechErrorCode = "permission-denied" | "no-microphone" | "no-speech" | "network" | "unknown";

export interface ListenHandlers {
  /** Everything heard so far, updated as the student speaks. */
  onText(text: string): void;
  /** Called exactly once with the final text, unless onError or abort ends it first. */
  onDone(text: string): void;
  onError(code: SpeechErrorCode): void;
}

export interface Listening {
  /** Stop recording and deliver what was heard. */
  stop(): void;
  /** Stop recording and discard it. No handler is called afterwards. */
  abort(): void;
}

/** Implement this to use another speech-to-text provider. */
export interface SpeechToText {
  readonly supported: boolean;
  listen(handlers: ListenHandlers): Listening;
}

/** The guide speaks for the training app, in a voice that is clearly not Margaret's. */
export type Speaker = "margaret" | "guide";

/** Implement this to use another text-to-speech provider. */
export interface TextToSpeech {
  readonly supported: boolean;
  /** Resolves when speaking has finished, failed or been cancelled. */
  speak(text: string, speaker: Speaker): Promise<void>;
  cancel(): void;
}

export interface VoiceServices {
  stt: SpeechToText;
  tts: TextToSpeech;
}
