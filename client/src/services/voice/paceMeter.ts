const MIN_WORDS = 8;
const MIN_MS = 2000;

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * Estimates speaking pace from live transcription. It counts from the first words heard, so the pause
 * between tapping the microphone and starting to talk does not matter.
 */
export function createPaceMeter(now: () => number = () => performance.now()) {
  let first: { at: number; words: number } | null = null;
  let last = { at: 0, words: 0 };

  return {
    hear(text: string) {
      const words = countWords(text);
      if (words === 0 || words === last.words) return;
      last = { at: now(), words };
      first ??= last;
    },
    /** Null when there is too little speech for a fair estimate. */
    wordsPerMinute(): number | null {
      if (!first) return null;
      const words = last.words - first.words;
      const ms = last.at - first.at;
      return words >= MIN_WORDS && ms >= MIN_MS ? Math.round((words / ms) * 60_000) : null;
    },
  };
}
