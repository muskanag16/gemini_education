import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createProvider } from "../../server/src/ai/createProvider.ts";
import { FallbackProvider } from "../../server/src/ai/fallbackProvider.ts";
import { OpenAICompatibleProvider } from "../../server/src/ai/openAICompatibleProvider.ts";
import { AIError, type GenerateRequest } from "../../server/src/ai/provider.ts";
import { type Config, loadConfig } from "../../server/src/config.ts";
import { mergeMemory } from "../../server/src/services/margaretService.ts";
import { FakeProvider } from "./fakeProvider.ts";

const ask: GenerateRequest<{ ok: boolean }> = {
  task: "test",
  system: "s",
  messages: [{ role: "user", content: "hi" }],
  schema: z.object({ ok: z.boolean() }),
  maxTokens: 10,
};

let server: Server | undefined;
afterEach(() => {
  server?.closeAllConnections();
  server?.close();
});

async function providerFor(listener: RequestListener, timeoutMs = 10_000) {
  server = createServer(listener);
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return new OpenAICompatibleProvider({ name: "t", baseUrl: `http://127.0.0.1:${port}`, model: "m", apiKey: "k", timeoutMs });
}

const content = (text: string): RequestListener => (_req, res) => res.end(JSON.stringify({ choices: [{ message: { content: text } }] }));

describe("OpenAI-compatible provider", () => {
  it("returns validated output", async () => {
    expect(await (await providerFor(content('{"ok":true}'))).generate(ask)).toEqual({ ok: true });
  });

  it.each<[string, RequestListener, string]>([
    ["429", (_q, r) => r.writeHead(429).end(), "rate_limited"],
    ["503", (_q, r) => r.writeHead(503).end(), "unavailable"],
    ["401", (_q, r) => r.writeHead(401).end(), "rejected"],
    ["400", (_q, r) => r.writeHead(400).end('{"error":{"code":"bad_request"}}'), "rejected"],
    ["Groq's malformed answer", (_q, r) => r.writeHead(400).end('{"error":{"code":"output_parse_failed"}}'), "invalid_output"],
    ["wrong shape", content('{"ok":"yes"}'), "invalid_output"],
    ["cut-off JSON", content('{"ok":'), "invalid_output"],
  ])("classifies %s", async (_name, listener, reason) => {
    await expect((await providerFor(listener)).generate(ask)).rejects.toMatchObject({ reason });
  });

  it("gives up on a silent model", async () => {
    await expect((await providerFor(() => {}, 100)).generate(ask)).rejects.toMatchObject({ reason: "timeout" });
  });
});

describe("fallback", () => {
  it("tries a busy model once more before moving on", async () => {
    const busy = () => new AIError("unavailable", "");
    const a = new FakeProvider("a", [busy(), { ok: true }, busy(), busy()]);
    const b = new FakeProvider("b", [{ ok: true }]);
    const chain = new FallbackProvider([a, b], Date.now, 0);
    await chain.generate(ask);
    expect([a.requests.length, b.requests.length]).toEqual([2, 0]);
    await chain.generate(ask);
    expect([a.requests.length, b.requests.length]).toEqual([4, 1]);
  });

  it("moves to the next model, rests the failed one, then tries it again", async () => {
    let now = 0;
    const a = new FakeProvider("a", [new AIError("rate_limited", ""), { ok: true }]);
    const b = new FakeProvider("b", [{ ok: true }, { ok: true }]);
    const chain = new FallbackProvider([a, b], () => now);
    await chain.generate(ask);
    await chain.generate(ask);
    expect([a.requests.length, b.requests.length]).toEqual([1, 2]);
    now = 30_001;
    await chain.generate(ask);
    expect([a.requests.length, b.requests.length]).toEqual([2, 2]);
  });

  it("fails when every model fails, instead of using scripted lines", async () => {
    const chain = new FallbackProvider([new FakeProvider("a", [new AIError("timeout", "")])]);
    await expect(chain.generate(ask)).rejects.toBeInstanceOf(AIError);
  });
});

describe("configuration", () => {
  it("uses demo mode only when no AI is configured", () => {
    const mode = (env: Record<string, string>) => {
      const config: Config = loadConfig(env);
      return createProvider(config, config.AI_PROVIDERS).mode;
    };
    expect(mode({})).toBe("demo");
    expect(mode({ GEMINI_API_KEY: "k" })).toBe("live");
    expect(mode({ AI_PROVIDERS: "ollama", OLLAMA_MODEL: "m" })).toBe("live");
  });
});

describe("mergeMemory", () => {
  it("skips repeats and replaces a corrected name", () => {
    const memory = mergeMemory(
      [{ kind: "student_name", text: "Sam" }, { kind: "promise", text: "Warm the room" }],
      [{ kind: "student_name", text: "Pat" }, { kind: "promise", text: "warm the room" }, { kind: "claim", text: " " }],
    );
    expect(memory).toEqual([{ kind: "promise", text: "Warm the room" }, { kind: "student_name", text: "Pat" }]);
  });
});
