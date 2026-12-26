import { z } from "zod";
import { AIError, type AIFailure, type GenerateRequest, type LLMProvider } from "./provider.ts";

export interface OpenAICompatibleOptions {
  /** Shown in logs, for example "gemini/gemini-3.5-flash-lite". */
  name: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs: number;
  /** Extra provider-specific request fields. */
  extraBody?: Record<string, unknown>;
}

const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullish() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number(), total_tokens: z.number() }).nullish().catch(null),
});

/** Talks to any service with an OpenAI-style chat endpoint: Gemini, Groq and Ollama all have one. */
export class OpenAICompatibleProvider implements LLMProvider {
  readonly mode = "live";
  readonly name: string;

  constructor(private readonly options: OpenAICompatibleOptions) {
    this.name = options.name;
  }

  async generate<T>(request: GenerateRequest<T>): Promise<T> {
    const { baseUrl, model, apiKey, extraBody } = this.options;
    const timeoutMs = Math.max(this.options.timeoutMs, request.timeoutMs ?? 0);
    const { $schema: _ignored, ...jsonSchema } = z.toJSONSchema(request.schema);
    const timeout = AbortSignal.timeout(timeoutMs);
    const startedAt = Date.now();

    let body: unknown;
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(apiKey && { authorization: `Bearer ${apiKey}` }) },
        signal: request.signal ? AbortSignal.any([timeout, request.signal]) : timeout,
        body: JSON.stringify({
          model,
          max_tokens: request.maxTokens,
          messages: [{ role: "system", content: request.system }, ...request.messages],
          response_format: { type: "json_schema", json_schema: { name: request.task, strict: true, schema: jsonSchema } },
          ...extraBody,
        }),
      });
      if (!response.ok) {
        // Provider error bodies can echo the request, so only the status and a known code are used.
        throw new AIError(await failureOf(response), `HTTP ${response.status}`);
      }
      body = await response.json();
    } catch (error) {
      if (error instanceof AIError) throw error;
      request.signal?.throwIfAborted();
      if (timeout.aborted) throw new AIError("timeout", `No answer within ${timeoutMs} ms`);
      throw new AIError("unavailable", error instanceof Error ? error.message : "Request failed");
    }

    const completion = completionSchema.safeParse(body);
    const content = completion.data?.choices[0]?.message.content;
    if (!content) throw new AIError("invalid_output", "Empty response");

    const usage = completion.data?.usage;
    // Sizes and timing only. Conversation text is never logged.
    // Gemini leaves thinking tokens out of completion_tokens but bills them, so output is worked out from the total.
    console.log(
      `[ai] ${request.task} ${this.name} ${Date.now() - startedAt}ms in=${usage?.prompt_tokens ?? "?"} out=${usage ? usage.total_tokens - usage.prompt_tokens : "?"}`,
    );
    return parseJson(content, request.schema);
  }
}

const errorBodySchema = z.object({ error: z.object({ code: z.string() }) });

/** Groq sends these with a 400 when the model's own answer was malformed. The request itself was fine. */
const BAD_ANSWER_CODES = ["json_validate_failed", "output_parse_failed"];

async function failureOf(response: Response): Promise<AIFailure> {
  if (response.status === 429) return "rate_limited";
  if (response.status >= 500) return "unavailable";
  const body = errorBodySchema.safeParse(await response.json().catch(() => null));
  return body.success && BAD_ANSWER_CODES.includes(body.data.error.code) ? "invalid_output" : "rejected";
}

function parseJson<T>(content: string, schema: z.ZodType<T>): T {
  try {
    return schema.parse(JSON.parse(content));
  } catch {
    throw new AIError("invalid_output", "Response did not match the expected format");
  }
}
