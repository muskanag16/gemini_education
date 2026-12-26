import type { Pause } from "../types";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { ErrorNotice } from "./ErrorNotice";

interface Props {
  pause: Pause;
  busy: boolean;
  error: string | null;
  onResume: () => void;
  onEnd: () => void;
}

export function PausedDialog({ pause, busy, error, onResume, onEnd }: Props) {
  return (
    <Dialog title="Simulation paused">
      <p className="mt-4 text-lg leading-relaxed">{pause.message}</p>
      {pause.level !== "crisis" && (
        <p className="mt-4 text-muted">Margaret is a fictional character. Pausing does not affect your feedback.</p>
      )}
      {error && (
        <div className="mt-4">
          <ErrorNotice message={error} />
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        {pause.level !== "crisis" && (
          <Button onClick={onResume} disabled={busy}>
            Continue when I'm ready
          </Button>
        )}
        <Button variant="secondary" onClick={onEnd} disabled={busy}>
          End the session
        </Button>
      </div>
    </Dialog>
  );
}
