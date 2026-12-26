import type { z } from "zod";

export interface LLMMessage {
  role: "user" | "assistant";
  content: string;
}

export interface GenerateRequest<T> {
  /** Names the task, for structured output and for logs. */
  task: string;
  system: string;
  messages: LLMMessage[];
  schema: z.ZodType<T>;
  maxTokens: number;
  /** For long answers that need more time than the model's usual limit. */
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface LLMProvider {
  readonly name: string;
  readonly mode: "live" | "demo";
  generate<T>(request: GenerateRequest<T>): Promise<T>;
}

export type AIFailure = "timeout" | "rate_limited" | "unavailable" | "invalid_output" | "rejected";

export class AIError extends Error {
  constructor(
    readonly reason: AIFailure,
    message: string,
  ) {
    super(message);
    this.name = "AIError";
  }
}
