import type { ListenHandlers, Speaker, VoiceServices } from "../../client/src/services/voice/types";

/** Lets a test play the part of the microphone and the loudspeaker. */
export class FakeVoice implements VoiceServices {
  spoken: string[] = [];
  speakers: Speaker[] = [];
  /** The open microphone, or null when nothing is recording. */
  mic: ListenHandlers | null = null;
  stops = 0;
  private finishSpeaking: () => void = () => {};

  finishLine() {
    this.finishSpeaking();
  }

  get talking() {
    return this.finishSpeaking !== FakeVoice.silent;
  }
  private static silent = () => {};

  stt = {
    supported: true,
    listen: (handlers: ListenHandlers) => {
      if (this.talking) throw new Error("The microphone opened while Margaret was speaking");
      this.mic = handlers;
      return { stop: () => void this.stops++, abort: () => void (this.mic = null) };
    },
  };

  tts = {
    supported: true,
    speak: (text: string, speaker: Speaker) => {
      this.speakers.push(speaker);
      this.spoken.push(text);
      return new Promise<void>((resolve) => {
        this.finishSpeaking = () => {
          this.finishSpeaking = FakeVoice.silent;
          resolve();
        };
      });
    },
    cancel: () => {
      this.finishSpeaking();
      this.finishSpeaking = FakeVoice.silent;
    },
  };

  static unsupported() {
    const voice = new FakeVoice();
    voice.stt.supported = false;
    return voice;
  }
}
