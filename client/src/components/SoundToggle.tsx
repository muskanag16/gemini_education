import { Volume2, VolumeX } from "lucide-react";
import { Button } from "./Button";

export function SoundToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const Icon = on ? Volume2 : VolumeX;
  return (
    <Button variant="quiet" className="shrink-0 px-2 text-sm" onClick={() => onChange(!on)}>
      <Icon aria-hidden className="size-5" />
      {on ? "Mute Margaret" : "Unmute Margaret"}
    </Button>
  );
}
