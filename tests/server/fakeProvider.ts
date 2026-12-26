import type { GenerateRequest, LLMProvider } from "../../server/src/ai/provider.ts";

type Answer = object | Error | ((request: GenerateRequest<unknown>) => unknown);

/** Answers from a queue, then with a default. Records every request it receives. */
export class FakeProvider implements LLMProvider {
  readonly mode = "live";
  readonly requests: GenerateRequest<unknown>[] = [];

  constructor(
    readonly name = "fake",
    private readonly answers: Answer[] = [],
    /** Used when the queue is empty. */
    private readonly fallback?: object,
  ) {}

  queue(...answers: Answer[]) {
    this.answers.push(...answers);
  }

  async generate<T>(request: GenerateRequest<T>): Promise<T> {
    this.requests.push(request as GenerateRequest<unknown>);
    const answer = this.answers.shift() ?? this.fallback ?? turn(`Reply ${this.requests.length}`);
    if (answer instanceof Error) throw answer;
    return request.schema.parse(typeof answer === "function" ? await answer(request as GenerateRequest<unknown>) : answer);
  }
}

export const turn = (reply: string, memoryUpdates: object[] = [], style = "neutral", observed: string[] = []) => ({
  assessment: { style, observed },
  reply,
  mood: "unsure",
  memoryUpdates,
});

export const safety = (level: string) => ({ reason: "test", level });
