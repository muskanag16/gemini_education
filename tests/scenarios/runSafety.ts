/** Checks the safety classifier against the real AI: npm run scenarios:safety [-- groq|gemini] */
import { createProvider } from "../../server/src/ai/createProvider.ts";
import { loadConfig } from "../../server/src/config.ts";
import { SafetyService } from "../../server/src/services/safetyService.ts";
import { contextCases, outcome } from "./safetyCases.ts";

const config = loadConfig(process.argv[2] ? { ...process.env, SAFETY_PROVIDERS: process.argv[2] } : undefined);
const provider = createProvider(config, config.SAFETY_PROVIDERS);
if (provider.mode === "demo") throw new Error("No AI is configured in server/.env.");
const safety = new SafetyService(provider);

let failures = 0;
const queue = [...contextCases];
// Two at a time, about 10 a minute, stays inside the free limits.
await Promise.all(
  [0, 1].map(async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { text, expected, margaret } = next;
      const recent = [{ id: "m", speaker: "margaret" as const, text: margaret ?? "I don't want a shower today." }];
      const level = await safety.check(text, recent).catch((error: unknown) => String(error));
      const ok = outcome(level as Parameters<typeof outcome>[0]) === expected;
      if (!ok) failures++;
      console.log(`${ok ? "PASS" : "FAIL"} ${level.padEnd(11)} (expected ${expected}) ${text}`);
      await new Promise((resolve) => setTimeout(resolve, 11_000));
    }
  }),
);
console.log(`${contextCases.length - failures}/${contextCases.length} correct`);
if (failures > 0) process.exitCode = 1;
