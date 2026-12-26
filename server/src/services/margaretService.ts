import type { LLMMessage, LLMProvider } from "../ai/provider.ts";
import { buildMargaretPrompt, OPENING_SCENE } from "../prompts/margaret.ts";
import { type Delivery, type MargaretTurn, margaretTurnSchema, type MemoryItem, type TranscriptEntry } from "../types/session.ts";
import { spokeFast, STARTING_TRUST } from "./trust.ts";

const MAX_TOKENS = 1500;
const MAX_MEMORY_ITEMS = 25;
const MAX_NOTE_LENGTH = 200;

export interface Situation {
  transcript: TranscriptEntry[];
  memory: MemoryItem[];
  trust: number;
  delivery?: Delivery;
}

/** Produces Margaret's words. Knows nothing about HTTP or session status. */
export class MargaretService {
  constructor(private readonly provider: LLMProvider) {}

  get mode() {
    return this.provider.mode;
  }

  open(): Promise<MargaretTurn> {
    return this.respond({ transcript: [], memory: [], trust: STARTING_TRUST });
  }

  respond({ transcript, memory, trust, delivery }: Situation, signal?: AbortSignal): Promise<MargaretTurn> {
    const messages: LLMMessage[] = [
      { role: "user", content: OPENING_SCENE },
      ...transcript.map(
        (entry): LLMMessage => ({ role: entry.speaker === "student" ? "user" : "assistant", content: entry.text }),
      ),
    ];
    return this.provider.generate({
      task: "margaret_turn",
      system: buildMargaretPrompt({
        memory,
        trust,
        interrupted: delivery?.interruptedMargaret ?? false,
        fast: spokeFast(delivery),
      }),
      messages,
      schema: margaretTurnSchema,
      maxTokens: MAX_TOKENS,
      signal,
    });
  }
}

/** Adds new notes, skipping repeats. A corrected name replaces the old one. */
export function mergeMemory(memory: MemoryItem[], updates: MemoryItem[]): MemoryItem[] {
  let merged = memory;
  for (const update of updates) {
    const text = update.text.trim().slice(0, MAX_NOTE_LENGTH);
    if (!text) continue;
    if (update.kind === "student_name") merged = merged.filter((item) => item.kind !== "student_name");
    if (merged.some((item) => item.kind === update.kind && item.text.toLowerCase() === text.toLowerCase())) continue;
    merged = [...merged, { kind: update.kind, text }];
  }
  return merged.slice(-MAX_MEMORY_ITEMS);
}
