import { LoaderCircle, Mic, MicOff, Square, Volume2 } from "lucide-react";

export type VoiceStatus = "idle" | "listening" | "processing" | "speaking" | "unavailable";

const LABELS: Record<VoiceStatus, string> = {
  idle: "Tap to speak",
  listening: "Listening… tap when you've finished",
  processing: "Finishing your sentence…",
  speaking: "Margaret is speaking. Let her finish, or tap to interrupt.",
  unavailable: "This browser can't listen. Use Chrome or Edge to speak, or type below.",
};

const ICONS = { idle: Mic, listening: Square, processing: LoaderCircle, speaking: Volume2, unavailable: MicOff };

interface Props {
  status: VoiceStatus;
  disabled?: boolean;
  onClick: () => void;
}

export function MicButton({ status, disabled = false, onClick }: Props) {
  const Icon = ICONS[status];
  const listening = status === "listening";
  return (
    <div className="flex min-w-0 items-center gap-3">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || status === "unavailable" || status === "processing"}
        aria-pressed={listening}
        aria-label={listening ? "Finish speaking" : "Speak to Margaret"}
        className={`relative grid size-16 shrink-0 place-items-center rounded-full text-white transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
          listening ? "bg-clay" : status === "speaking" ? "bg-blue" : "bg-sage hover:bg-sage-dark"
        }`}
      >
        {listening && <span aria-hidden className="absolute inset-0 rounded-full border-4 border-clay motion-safe:animate-ping" />}
        <Icon aria-hidden className={`size-7 ${status === "processing" ? "motion-safe:animate-spin" : ""}`} />
      </button>
      <span role="status" className="text-sm text-muted">
        {LABELS[status]}
      </span>
    </div>
  );
}
