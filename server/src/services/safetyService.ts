import type { LLMProvider } from "../ai/provider.ts";
import { SAFETY_PROMPT } from "../prompts/safety.ts";
import { type SafetyLevel, safetyCheckSchema, type TranscriptEntry } from "../types/session.ts";
import { matchSafetyRules } from "./safetyRules.ts";

const RECENT_MESSAGES = 4;

/** Watches over the student. Separate from Margaret, so her character can never talk it out of a pause. */
export class SafetyService {
  constructor(private readonly provider: LLMProvider) {}

  /** Throws if the check cannot be completed. Callers must not continue without a result. */
  async check(message: string, transcript: TranscriptEntry[], signal?: AbortSignal): Promise<SafetyLevel> {
    const certain = matchSafetyRules(message);
    if (certain) return certain;

    const recent = transcript
      .slice(-RECENT_MESSAGES)
      .map((entry) => `${entry.speaker === "student" ? "Student" : "Margaret"}: ${entry.text}`)
      .join("\n");
    const { level } = await this.provider.generate({
      task: "safety_check",
      system: SAFETY_PROMPT,
      messages: [{ role: "user", content: `RECENT CONVERSATION\n${recent || "(none)"}\n\nLATEST STUDENT MESSAGE\n${message}` }],
      schema: safetyCheckSchema,
      maxTokens: 300,
      signal,
    });
    return level;
  }
}
