import type { Config } from "../config.ts";
import { DemoProvider } from "./demoProvider.ts";
import { FallbackProvider } from "./fallbackProvider.ts";
import { OpenAICompatibleProvider } from "./openAICompatibleProvider.ts";
import type { LLMProvider } from "./provider.ts";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
const GROQ_URL = "https://api.groq.com/openai/v1";

/** Each service's best model comes before anyone's backup models, which are slower. */
export function createProvider(config: Config, order: Config["AI_PROVIDERS"]): LLMProvider {
  const byService = order.map((name) => modelsFor(name, config));
  const providers = [...byService.flatMap((models) => models.slice(0, 1)), ...byService.flatMap((models) => models.slice(1))];
  return providers.length > 0 ? new FallbackProvider(providers) : new DemoProvider();
}

function modelsFor(name: Config["AI_PROVIDERS"][number], config: Config): LLMProvider[] {
  switch (name) {
    case "gemini":
      if (!config.GEMINI_API_KEY) return [];
      // Each Gemini model has its own free quota, so several are tried in order.
      return config.GEMINI_MODEL.map(
        (model) =>
          new OpenAICompatibleProvider({
            name: `gemini/${model}`,
            baseUrl: GEMINI_URL,
            model,
            apiKey: config.GEMINI_API_KEY,
            timeoutMs: 8_000,
            extraBody: { reasoning_effort: "low" },
          }),
      );
    case "groq":
      if (!config.GROQ_API_KEY) return [];
      return [
        new OpenAICompatibleProvider({
          name: `groq/${config.GROQ_MODEL}`,
          baseUrl: GROQ_URL,
          model: config.GROQ_MODEL,
          apiKey: config.GROQ_API_KEY,
          timeoutMs: 8_000,
          extraBody: { reasoning_effort: "low" },
        }),
      ];
    case "ollama":
      if (!config.OLLAMA_MODEL) return [];
      return [
        new OpenAICompatibleProvider({
          name: `ollama/${config.OLLAMA_MODEL}`,
          baseUrl: `${config.OLLAMA_BASE_URL}/v1`,
          model: config.OLLAMA_MODEL,
          // A laptop without a graphics card is slow, especially on the first reply.
          timeoutMs: 60_000,
        }),
      ];
  }
}
