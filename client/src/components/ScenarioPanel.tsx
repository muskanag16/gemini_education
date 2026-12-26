import type { Mood } from "../types";
import { MargaretAvatar } from "./MargaretAvatar";

export function ScenarioPanel({ mood }: { mood: Mood }) {
  return (
    <aside aria-label="About Margaret" className="relative border-b border-line bg-linen px-4 py-2 short:hidden lg:w-80 lg:shrink-0 lg:border-r lg:border-b-0 lg:p-8">
      <div className="flex items-center gap-4 lg:flex-col lg:items-start">
        <MargaretAvatar mood={mood} className="size-14 lg:size-36" />
        <div>
          <h2 className="font-serif text-2xl">Margaret</h2>
          <p className="hidden text-muted lg:block">82, care home resident</p>
          {/* Opens over the conversation, so small screens keep room for it. */}
          <details className="lg:hidden">
            <summary className="cursor-pointer py-2 font-medium text-blue">About this visit</summary>
            <div className="absolute inset-x-0 top-full z-10 max-h-[60dvh] overflow-y-auto border-b border-line bg-linen p-4 shadow-lg">
              <VisitNotes />
            </div>
          </details>
        </div>
      </div>
      <div className="mt-6 hidden lg:block">
        <VisitNotes />
      </div>
    </aside>
  );
}

function VisitNotes() {
  return (
    <div className="space-y-4 leading-relaxed">
      <p>Margaret has mild memory loss. A shower is planned this morning, and she is reluctant to have one.</p>
      <p>
        <strong className="font-semibold">Your aim</strong> is to listen, explain and respect her choice. She may still say no,
        and that can be a good outcome.
      </p>
      <p className="text-sm text-muted">Margaret is a fictional AI character. Please don't share real names or personal details.</p>
    </div>
  );
}
