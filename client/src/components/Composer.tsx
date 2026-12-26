import { Send } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "./Button";
import { ErrorNotice } from "./ErrorNotice";
import type { useVoice } from "../hooks/useVoice";
import { MicButton } from "./MicButton";
import { SoundToggle } from "./SoundToggle";

const MAX_LENGTH = 1000;

interface Props {
  disabled: boolean;
  voice: ReturnType<typeof useVoice>;
  onSend: (text: string) => void;
}

export function Composer({ disabled, voice, onSend }: Props) {
  const [text, setText] = useState("");
  const trimmed = text.trim();
  const recording = voice.status === "listening" || voice.status === "processing";
  const cannotSend = disabled || recording || !trimmed;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (cannotSend) return;
    voice.hush();
    onSend(trimmed);
    setText("");
  };

  return (
    <div className="border-t border-line bg-white px-4 py-3 sm:px-8 sm:py-4 short:py-2">
      <div className="mx-auto flex max-w-2xl flex-col gap-3 short:gap-2">
        <div className="flex items-center justify-between gap-2">
          <MicButton status={voice.status} disabled={disabled} onClick={voice.toggleMic} />
          {voice.canSpeak && <SoundToggle on={voice.soundOn} onChange={voice.setSoundOn} />}
        </div>
        {voice.heard && <p className="max-h-24 overflow-y-auto rounded-xl bg-mist px-4 py-2">{voice.heard}</p>}
        {voice.error && <ErrorNotice message={voice.error} />}
        <form onSubmit={submit} className="flex gap-2">
          <label htmlFor="message" className="sr-only">
            Type what you would say to Margaret
          </label>
          <input
            id="message"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX_LENGTH}
            autoComplete="off"
            placeholder="Or type what you'd say"
            className="min-h-11 min-w-0 flex-1 rounded-full border border-muted bg-cream px-5 placeholder:text-muted"
          />
          <Button type="submit" disabled={cannotSend}>
            <Send aria-hidden className="size-4" />
            Send
          </Button>
        </form>
      </div>
    </div>
  );
}
