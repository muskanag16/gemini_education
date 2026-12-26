import type { Speaker, TextToSpeech } from "./types";

type VoiceInfo = Pick<SpeechSynthesisVoice, "name" | "lang">;

const FEMALE = /female|sonia|libby|maisie|hazel|susan|martha|serena|kate|zira|jenny|aria|samantha/i;

/** Prefers a British woman's voice, then any natural-sounding or female English voice. */
export function chooseVoice<T extends VoiceInfo>(voices: T[]): T | undefined {
  const score = ({ name, lang }: VoiceInfo) =>
    (/^en[-_]GB/i.test(lang) ? 4 : 0) +
    (FEMALE.test(name) ? 5 : 0) +
    (/natural|google|online/i.test(name) ? 2 : 0);
  return voices
    .filter((voice) => /^en/i.test(voice.lang))
    .reduce<T | undefined>((best, voice) => (best && score(best) >= score(voice) ? best : voice), undefined);
}

/** The guide uses any other English voice, so it is obvious that Margaret has stopped talking. */
export function voiceFor<T extends VoiceInfo>(speaker: Speaker, voices: T[]): T | undefined {
  const margaret = chooseVoice(voices);
  if (speaker === "margaret") return margaret;
  return chooseVoice(voices.filter((voice) => voice !== margaret)) ?? margaret;
}

/** Chrome cuts off long utterances with some voices, so each sentence is spoken separately. */
export function splitSentences(text: string): string[] {
  return (text.match(/[^.!?…]+(?:[.!?…]+["'”’]*|$)/g) ?? [text]).map((s) => s.trim()).filter(Boolean);
}

export function createBrowserTextToSpeech(): TextToSpeech {
  const synth = "speechSynthesis" in window ? window.speechSynthesis : undefined;
  let finishCurrent: () => void = () => {};
  // Ask early: Chrome loads its voice list in the background.
  synth?.getVoices();

  const cancel = () => {
    synth?.cancel();
    finishCurrent();
  };

  return {
    supported: synth !== undefined,
    cancel,
    speak(text, speaker) {
      cancel();
      if (!synth) return Promise.resolve();
      return new Promise<void>((resolve) => {
        let finished = false;
        // Some browsers never report the end of speech. Do not leave the microphone waiting for it.
        const limit = setTimeout(() => finish(), 4000 + text.length * 150);
        const finish = () => {
          if (finished) return;
          finished = true;
          clearTimeout(limit);
          resolve();
        };
        finishCurrent = finish;

        const voice = voiceFor(speaker, synth.getVoices());
        const sentences = splitSentences(text);
        sentences.forEach((sentence, index) => {
          const utterance = new SpeechSynthesisUtterance(sentence);
          if (voice) utterance.voice = voice;
          utterance.lang = voice?.lang ?? "en-GB";
          // Margaret is a little slower, like an older speaker, but still natural.
          utterance.rate = speaker === "margaret" ? 0.88 : 1;
          utterance.onerror = finish;
          if (index === sentences.length - 1) utterance.onend = finish;
          synth.speak(utterance);
        });
      });
    },
  };
}
