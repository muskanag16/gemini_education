import type { FeedbackArea } from "../types";

export function AreaScore({ name, area }: { name: string; area: FeedbackArea }) {
  return (
    <section className="border-t border-line py-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-2xl">{name}</h2>
        {area.score === null ? (
          <p className="text-muted">Not scored</p>
        ) : (
          <p className="font-medium">
            <span className="text-2xl">{area.score}</span>
            <span className="text-muted"> / 100</span>
          </p>
        )}
      </div>
      {area.score !== null && (
        <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-sage-soft">
          <div className="h-full rounded-full bg-sage" style={{ width: `${area.score}%` }} />
        </div>
      )}
      <p className="mt-4 leading-relaxed">{area.summary}</p>
      {area.evidence.map(({ quote, comment }) => (
        <figure key={quote + comment} className="mt-4 rounded-xl bg-mist px-4 py-3">
          <blockquote className="font-serif text-lg">“{quote}”</blockquote>
          <figcaption className="mt-1 text-sm">{comment}</figcaption>
        </figure>
      ))}
    </section>
  );
}
