import { z } from "zod";
import type { Feedback } from "./feedback.ts";

export const memoryItemSchema = z.object({
  kind: z.enum(["student_name", "promise", "claim", "preference"]),
  text: z.string(),
});
export type MemoryItem = z.infer<typeof memoryItemSchema>;

export const assessmentSchema = z.object({
  style: z.enum(["respectful", "neutral", "rushed", "forceful"]),
  observed: z.array(
    z.enum([
      "introduced_self",
      "asked_permission",
      "offered_choice",
      "explained_action",
      "acknowledged_concern",
      "respected_refusal",
      "gave_command",
      "ignored_concern",
      "dismissive",
      "patronising",
      "threatened",
    ]),
  ),
});
export type Assessment = z.infer<typeof assessmentSchema>;

/** The assessment comes first, so the model judges the student's message before answering it. */
export const margaretTurnSchema = z.object({
  assessment: assessmentSchema,
  reply: z.string().trim().min(1),
  mood: z.enum(["content", "unsure", "anxious", "upset"]),
  memoryUpdates: z.array(memoryItemSchema),
});
export type MargaretTurn = z.infer<typeof margaretTurnSchema>;

/** How a spoken message was delivered. Absent when the student typed. */
export interface Delivery {
  wordsPerMinute: number | null;
  interruptedMargaret: boolean;
}

export interface Reply {
  id: string;
  text: string;
  mood: MargaretTurn["mood"];
}

export interface TranscriptEntry {
  id: string;
  speaker: "student" | "margaret";
  text: string;
  /** Only for spoken student messages. */
  delivery?: Delivery;
}

export interface TurnResult {
  status: "active" | "paused";
  safety: { level: SafetyLevel; message?: string };
  reply: Reply | null;
}

export const safetyCheckSchema = z.object({
  reason: z.string(),
  level: z.enum(["none", "frustration", "distress", "crisis"]),
});
export type SafetyLevel = z.infer<typeof safetyCheckSchema>["level"];

export interface Session {
  id: string;
  status: "active" | "paused" | "ended";
  /** After a crisis the role-play cannot be resumed and is not scored. */
  crisis: boolean;
  transcript: TranscriptEntry[];
  memory: MemoryItem[];
  /** 0 to 100. Never sent to the browser: a visible score would invite playing to the meter. */
  trust: number;
  lastUsedAt: number;
  /** Finished turns by client message ID, so a repeated request returns the same answer. */
  completedTurns: Map<string, TurnResult>;
  currentTurn: { clientMessageId: string; controller: AbortController; result: Promise<TurnResult> } | null;
  /** Kept so that asking twice gives the same report. */
  feedback: Promise<Feedback> | null;
}
