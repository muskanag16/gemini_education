import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceStatus } from "../components/MicButton";
import { createPaceMeter } from "../services/voice/paceMeter";
import type { Listening, Speaker, SpeechErrorCode, VoiceServices } from "../services/voice/types";
import type { Delivery } from "../types";

const ERROR_MESSAGES: Record<SpeechErrorCode, string> = {
  "permission-denied":
    "The microphone is blocked. Allow it from the icon beside the web address, then try again. You can also type instead.",
  "no-microphone": "No microphone was found. Check that it's plugged in, or type instead.",
  "no-speech": "I didn't hear anything. Tap the microphone and try again.",
  network: "Speech recognition couldn't connect. Check your internet connection, or type instead.",
  unknown: "The microphone stopped unexpectedly. Please try again, or type instead.",
};

interface Options {
  voice: VoiceServices;
  /** When false, the microphone closes and everything goes quiet. */
  active: boolean;
  /** Spoken whenever its ID changes. */
  line: { id: string; text: string; speaker: Speaker } | undefined;
  onTranscript: (text: string, delivery: Delivery) => void;
}

export function useVoice({ voice: { stt, tts }, active, line, onTranscript }: Options) {
  const [phase, setPhase] = useState<"idle" | "listening" | "processing">("idle");
  const [speaking, setSpeaking] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [heard, setHeard] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listening = useRef<Listening | null>(null);
  const deliver = useRef(onTranscript);
  useEffect(() => {
    deliver.current = onTranscript;
  });

  const lineId = line?.id;
  const lineText = line?.text;
  const speaker = line?.speaker;
  useEffect(() => {
    if (!active || !soundOn || !lineId || !lineText || !speaker) return;
    let current = true;
    setSpeaking(true);
    void tts.speak(lineText, speaker).then(() => {
      if (current) setSpeaking(false);
    });
    return () => {
      current = false;
      setSpeaking(false);
      tts.cancel();
    };
  }, [active, soundOn, lineId, lineText, speaker, tts]);

  const reset = useCallback(() => {
    listening.current = null;
    setPhase("idle");
    setHeard("");
  }, []);

  useEffect(() => {
    if (!active) return;
    return () => {
      listening.current?.abort();
      reset();
    };
  }, [active, reset]);

  const toggleMic = useCallback(() => {
    if (listening.current) {
      setPhase("processing");
      listening.current.stop();
      return;
    }
    const interruptedMargaret = speaking;
    const pace = createPaceMeter();
    // Stop Margaret first, so the microphone does not hear her.
    tts.cancel();
    setSpeaking(false);
    setError(null);
    try {
      listening.current = stt.listen({
        onText: (text) => {
          pace.hear(text);
          setHeard(text);
        },
        onDone: (text) => {
          reset();
          deliver.current(text, { wordsPerMinute: pace.wordsPerMinute(), interruptedMargaret });
        },
        onError: (code) => {
          reset();
          setError(ERROR_MESSAGES[code]);
        },
      });
      setPhase("listening");
    } catch {
      reset();
      setError(ERROR_MESSAGES.unknown);
    }
  }, [reset, speaking, stt, tts]);

  /** For typed messages: stop Margaret mid-sentence and clear old microphone errors. */
  const hush = useCallback(() => {
    tts.cancel();
    setSpeaking(false);
    setError(null);
  }, [tts]);

  const status: VoiceStatus = !stt.supported ? "unavailable" : phase !== "idle" ? phase : speaking ? "speaking" : "idle";
  return { status, heard, error, soundOn, canSpeak: tts.supported, setSoundOn, toggleMic, hush };
}
