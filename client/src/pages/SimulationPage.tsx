import { useState } from "react";
import { Button } from "../components/Button";
import { Composer } from "../components/Composer";
import { Conversation } from "../components/Conversation";
import { Dialog } from "../components/Dialog";
import { ErrorNotice } from "../components/ErrorNotice";
import { PausedDialog } from "../components/PausedDialog";
import { ScenarioPanel } from "../components/ScenarioPanel";
import type { Simulation } from "../hooks/useSimulation";
import { useVoice } from "../hooks/useVoice";
import type { VoiceServices } from "../services/voice/types";

export function SimulationPage({ simulation, voice: services }: { simulation: Simulation; voice: VoiceServices }) {
  const { state, send, retry, pause, resume, end, reset } = simulation;
  const over = state.awaitingFeedback || state.expired;
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const busy = state.busy !== null;
  const lastReply = state.messages.findLast((message) => message.speaker === "margaret");
  const voice = useVoice({
    voice: services,
    active: !confirmingEnd && !over && state.busy !== "ending" && state.busy !== "pausing",
    line: state.pause
      ? { id: "pause", text: state.pause.message, speaker: "guide" }
      : lastReply && { id: lastReply.id, text: lastReply.text, speaker: "margaret" },
    onTranscript: send,
  });

  return (
    <div className="flex h-dvh flex-col lg:flex-row">
      <ScenarioPanel mood={state.mood} />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <h1 className="sr-only">Conversation with Margaret</h1>
        <header className="flex flex-wrap items-center justify-end gap-2 border-b border-line px-4 py-2 sm:px-8 sm:py-3 short:py-1">
          {state.mode === "demo" && (
            <p className="mr-auto rounded-full bg-clay-soft px-3 py-1 text-sm text-clay">Demo mode: scripted replies</p>
          )}
          <Button variant="secondary" onClick={pause} disabled={state.busy === "pausing" || state.busy === "ending" || over}>
            I need a break
          </Button>
          <Button variant="secondary" onClick={() => setConfirmingEnd(true)} disabled={state.busy === "ending" || over}>
            End simulation
          </Button>
        </header>
        <Conversation messages={state.messages} replying={state.busy === "replying"} canRetry={!busy && !over} onRetry={retry} />
        {state.busy === "ending" && (
          <p role="status" className="px-4 pb-4 text-center text-muted">
            Preparing your feedback…
          </p>
        )}
        {state.error && !state.pause && (
          <div className="mx-auto w-full max-w-2xl px-4 pb-4">
            <ErrorNotice message={state.error} />
            {over && (
              <div className="mt-3 flex flex-wrap gap-3">
                {state.awaitingFeedback && <Button onClick={end}>Get my feedback</Button>}
                <Button variant="secondary" onClick={reset}>
                  Start again
                </Button>
              </div>
            )}
          </div>
        )}
        {!over && <Composer disabled={busy} voice={voice} onSend={send} />}
      </main>
      {state.pause && <PausedDialog pause={state.pause} busy={busy} error={state.error} onResume={resume} onEnd={end} />}
      {confirmingEnd && !state.pause && (
        <Dialog title="End the simulation?" onDismiss={() => setConfirmingEnd(false)}>
          <p className="mt-4 leading-relaxed">You'll get feedback on the conversation so far. You can't return to it afterwards.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              onClick={() => {
                setConfirmingEnd(false);
                end();
              }}
            >
              End and see feedback
            </Button>
            <Button variant="secondary" onClick={() => setConfirmingEnd(false)}>
              Keep talking
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
