import { AIError, type LLMProvider } from "../ai/provider.ts";
import { DEMO_MESSAGE, FEEDBACK_PROMPT, NO_EVIDENCE_SUMMARY, TOO_SHORT_MESSAGE } from "../prompts/feedback.ts";
import { type Feedback, type FeedbackArea, type FeedbackDraft, feedbackDraftSchema, type Rating } from "../types/feedback.ts";
import type { TranscriptEntry } from "../types/session.ts";
import { spokeFast } from "./trust.ts";

type Report = Extract<Feedback, { kind: "report" }>;

const MIN_MESSAGES = 3;
const MIN_WORDS = 15;
const MAX_POINTS = 3;
const MAX_EVIDENCE = 2;
const ATTEMPTS = 2;

const POINTS: Record<Exclude<Rating, "not_applicable">, number> = { strong: 100, adequate: 75, weak: 40, poor: 10 };

/**
 * One criterion matters most for consent (avoided_pressure) and for dignity (acknowledged_concerns).
 * Its rating limits the area's score, so good manners elsewhere cannot average away a threat or an ignored worry.
 */
const LIMIT: Record<Rating, number> = { strong: 100, adequate: 85, weak: 60, poor: 30, not_applicable: 100 };

/** Writes the report. The model rates and explains; this code checks its quotes and works out the scores. */
export class FeedbackService {
  constructor(private readonly provider: LLMProvider) {}

  async report(transcript: TranscriptEntry[]): Promise<Feedback> {
    if (this.provider.mode === "demo") return { kind: "insufficient", message: DEMO_MESSAGE };

    const spoken = transcript.filter((entry) => entry.speaker === "student").map((entry) => entry.text);
    if (spoken.length < MIN_MESSAGES || words(spoken.join(" ")).length < MIN_WORDS) {
      return { kind: "insufficient", message: TOO_SHORT_MESSAGE };
    }

    let report: Report | null = null;
    for (let attempt = 1; attempt <= ATTEMPTS && !(report && isFullyBacked(report)); attempt++) {
      const draft = await this.provider.generate({
        task: "feedback_report",
        system: FEEDBACK_PROMPT,
        messages: [{ role: "user", content: `CONVERSATION\n${transcript.map(describe).join("\n")}` }],
        schema: feedbackDraftSchema,
        maxTokens: 4000,
        timeoutMs: 25_000,
      });
      report = buildReport(draft, spoken) ?? report;
    }
    if (!report) throw new AIError("invalid_output", "Feedback was not backed by the student's words");
    return report;
  }
}

const isFullyBacked = ({ communication, consent, dignity }: Report) =>
  [communication, consent, dignity].every(({ summary }) => summary !== NO_EVIDENCE_SUMMARY);

/** An area is scored only if a genuine quote backs it. Returns null when none is, because such a report cannot be trusted. */
export function buildReport(draft: FeedbackDraft, spoken: string[]): Report | null {
  const toArea = (
    { ratings, summary, evidence }: FeedbackDraft["communication" | "consent" | "dignity"],
    keyRating: Rating = "not_applicable",
  ): FeedbackArea => {
    const score = average(
      Object.values(ratings)
        .filter((rating) => rating !== "not_applicable")
        .map((rating) => POINTS[rating]),
    );
    if (score === null) return { score, summary, evidence: [] };
    const genuine = evidence.filter(({ quote }) => wasSaid(quote, spoken)).slice(0, MAX_EVIDENCE);
    if (genuine.length === 0) return { score: null, summary: NO_EVIDENCE_SUMMARY, evidence: [] };
    return { score: Math.min(score, LIMIT[keyRating]), summary, evidence: genuine };
  };

  const communication = toArea(draft.communication);
  const consent = toArea(draft.consent, draft.consent.ratings.avoided_pressure);
  const dignity = toArea(draft.dignity, draft.dignity.ratings.acknowledged_concerns);

  const overall = average([communication, consent, dignity].flatMap(({ score }) => (score === null ? [] : [score])));
  if (overall === null) return null;
  return {
    kind: "report",
    overall,
    communication,
    consent,
    dignity,
    strengths: draft.strengths.slice(0, MAX_POINTS),
    improvements: draft.improvements.slice(0, MAX_POINTS),
    recommendation: `${draft.recommendation.advice} You could say: “${draft.recommendation.example}”`,
  };
}

function describe({ speaker, text, delivery }: TranscriptEntry): string {
  if (speaker === "margaret") return `Margaret: ${text}`;
  const notes = [delivery?.interruptedMargaret && "spoke over Margaret", spokeFast(delivery) && "spoke very fast"].filter(Boolean);
  return `Student${notes.length > 0 ? ` (${notes.join(", ")})` : ""}: ${text}`;
}

/** Compares words only, because the model may tidy capitals and punctuation. */
function wasSaid(quote: string, spoken: string[]): boolean {
  const wanted = words(quote).join(" ");
  return wanted !== "" && spoken.some((text) => ` ${words(text).join(" ")} `.includes(` ${wanted} `));
}

const words = (text: string) => text.toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

const average = (values: number[]) =>
  values.length === 0 ? null : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
