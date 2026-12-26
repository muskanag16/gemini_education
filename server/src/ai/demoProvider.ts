import type { GenerateRequest, LLMProvider } from "./provider.ts";

const LINES = [
  { reply: "Hello? Is somebody there?", mood: "unsure" },
  { reply: "Oh, hello dear. I was just looking out at the garden.", mood: "content" },
  { reply: "A shower? I don't know about that. It's ever so cold in there.", mood: "anxious" },
  { reply: "I do like to take my time, you know.", mood: "unsure" },
];

/** Scripted lines so the screens can be seen without any AI. The UI labels this as demo mode. */
export class DemoProvider implements LLMProvider {
  readonly name = "demo";
  readonly mode = "demo";

  async generate<T>(request: GenerateRequest<T>): Promise<T> {
    if (request.task === "safety_check") return request.schema.parse({ reason: "Demo mode", level: "none" });
    const turn = request.messages.filter((m) => m.role === "user").length - 1;
    const line = LINES[turn === 0 ? 0 : 1 + ((turn - 1) % (LINES.length - 1))];
    return request.schema.parse({ ...line, assessment: { style: "neutral", observed: [] }, memoryUpdates: [] });
  }
}
