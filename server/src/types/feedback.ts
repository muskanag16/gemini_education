import { z } from "zod";

/** "not_applicable" means the conversation gave no chance to show it. Such criteria are left out of the score. */
const rating = z.enum(["strong", "adequate", "weak", "poor", "not_applicable"]);
export type Rating = z.infer<typeof rating>;

const area = <T extends z.ZodRawShape>(ratings: T) =>
  z.object({
    ratings: z.object(ratings),
    evidence: z.array(z.object({ quote: z.string(), comment: z.string() })),
    summary: z.string().trim().min(1),
  });

/** What the model returns. It rates fixed criteria and never sees or chooses a score. */
export const feedbackDraftSchema = z.object({
  /** Working notes come first, so the ratings rest on what was said. Never sent to the browser. */
  notes: z.array(z.string()),
  communication: area({ patience: rating, listening: rating, explaining: rating, respectful_language: rating }),
  consent: area({ asked_permission: rating, offered_choices: rating, respected_refusal: rating, avoided_pressure: rating }),
  dignity: area({ privacy: rating, independence: rating, acknowledged_concerns: rating, avoided_patronising: rating }),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  recommendation: z.object({ advice: z.string().trim().min(1), example: z.string().trim().min(1) }),
});
export type FeedbackDraft = z.infer<typeof feedbackDraftSchema>;

export interface FeedbackArea {
  /** Null when the conversation gave nothing to judge. */
  score: number | null;
  summary: string;
  evidence: { quote: string; comment: string }[];
}

export type Feedback =
  | { kind: "insufficient"; message: string }
  | {
      kind: "report";
      overall: number;
      communication: FeedbackArea;
      consent: FeedbackArea;
      dignity: FeedbackArea;
      strengths: string[];
      improvements: string[];
      recommendation: string;
    };
