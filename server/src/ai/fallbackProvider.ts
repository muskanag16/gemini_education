import { AIError, type AIFailure, type GenerateRequest, type LLMProvider } from "./provider.ts";

/** How long to skip a model after each kind of failure. Bad output is a one-off, so the model is not skipped. */
const REST_MS: Record<AIFailure, number> = {
  rate_limited: 30_000,
  timeout: 20_000,
  unavailable: 20_000,
  rejected: 300_000,
  invalid_output: 0,
};

/**
 * Tries real models in order. A model that is out of quota, slow or down is skipped for a while,
 * so one bad model does not slow down every turn.
 */
export class FallbackProvider implements LLMProvider {
  readonly name = "fallback";
  readonly mode = "live";
  private readonly restingUntil = new Map<LLMProvider, number>();

  constructor(
    private readonly providers: LLMProvider[],
    private readonly now: () => number = Date.now,
    private readonly retryDelayMs = 400,
  ) {}

  async generate<T>(request: GenerateRequest<T>): Promise<T> {
    const ready = this.providers.filter((p) => (this.restingUntil.get(p) ?? 0) <= this.now());
    let lastError = new AIError("unavailable", "No AI model is available");

    // If everything is resting, try them all anyway instead of failing without asking.
    for (const provider of ready.length > 0 ? ready : this.providers) {
      try {
        const result = await this.generateWithRetry(provider, request);
        this.restingUntil.delete(provider);
        return result;
      } catch (error) {
        if (!(error instanceof AIError)) throw error;
        console.warn(`[ai] ${request.task} ${provider.name} failed: ${error.reason} (${error.message})`);
        this.restingUntil.set(provider, this.now() + REST_MS[error.reason]);
        lastError = error;
      }
    }
    throw lastError;
  }

  /** "Busy" errors usually clear at once, so a quick second try beats switching to a slower model. */
  private async generateWithRetry<T>(provider: LLMProvider, request: GenerateRequest<T>): Promise<T> {
    try {
      return await provider.generate(request);
    } catch (error) {
      if (!(error instanceof AIError) || error.reason !== "unavailable") throw error;
      await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs));
      request.signal?.throwIfAborted();
      return provider.generate(request);
    }
  }
}
