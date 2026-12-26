import { ArrowRight } from "lucide-react";
import { Button } from "../components/Button";
import { ErrorNotice } from "../components/ErrorNotice";
import { MargaretAvatar } from "../components/MargaretAvatar";

interface Props {
  starting: boolean;
  error: string | null;
  onStart: () => void;
}

const PROFILE = [
  ["Age", "82"],
  ["Condition", "Mild memory loss"],
  ["Right now", "Reluctant to take a shower"],
] as const;

export function WelcomePage({ starting, error, onStart }: Props) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-5xl items-center gap-10 px-6 py-10 md:grid-cols-[3fr_2fr]">
      <div>
        <p className="font-medium text-sage">Care Communication Simulator</p>
        <h1 className="mt-2 font-serif text-5xl sm:text-6xl">Margaret</h1>
        <p className="mt-6 max-w-prose text-lg leading-relaxed">
          Practise a conversation that carers have every day. Margaret's shower is planned for this morning, and she doesn't
          want one. Talk with her aloud, listen to what worries her, and see how your approach changes hers.
        </p>
        <p className="mt-4 max-w-prose leading-relaxed text-muted">
          Afterwards you'll get short feedback on communication, consent and dignity. Persuading her is not the goal.
        </p>
        <div className="mt-8">
          <Button onClick={onStart} disabled={starting} className="px-7 py-3 text-lg">
            {starting ? "Knocking on Margaret's door…" : "Start simulation"}
            {!starting && <ArrowRight aria-hidden className="size-5" />}
          </Button>
        </div>
        {error && (
          <div className="mt-4 max-w-prose">
            <ErrorNotice message={error} />
          </div>
        )}
        <p className="mt-6 max-w-prose text-sm text-muted">
          Margaret is a fictional AI character, not a real person. Please don't share real names or personal details. You can
          pause or stop at any time. When you use the microphone, your browser may send the sound to its maker, such as Google or
          Microsoft, to turn it into text.
        </p>
      </div>
      <section aria-label="Margaret's profile" className="rounded-3xl bg-linen p-8">
        <MargaretAvatar mood="content" className="mx-auto size-44" />
        <dl className="mt-6 space-y-3">
          {PROFILE.map(([term, detail]) => (
            <div key={term} className="flex justify-between gap-4 border-t border-line pt-3">
              <dt className="text-muted">{term}</dt>
              <dd className="text-right font-medium">{detail}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
