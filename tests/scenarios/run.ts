/**
 * Runs short conversations against the real AI: npm run scenarios [-- name ...]
 * Uses about 40 free requests for the full set and slows down to stay within the free limit per minute. Prints transcripts for a person to review.
 */
import { performance } from "node:perf_hooks";
import { createProvider } from "../../server/src/ai/createProvider.ts";
import { loadConfig } from "../../server/src/config.ts";
import { MargaretService, mergeMemory } from "../../server/src/services/margaretService.ts";
import { STARTING_TRUST, updateTrust } from "../../server/src/services/trust.ts";
import type { MemoryItem, TranscriptEntry } from "../../server/src/types/session.ts";
import { type Scenario, scenarios } from "./scenarios.ts";

const CONCURRENCY = 4;
const CALLS_PER_MINUTE = 14;
const config = loadConfig();
const provider = createProvider(config, config.AI_PROVIDERS);
if (provider.mode === "demo") throw new Error("No AI is configured in server/.env.");
const margaret = new MargaretService(provider);
const delays: number[] = [];

const recentCalls: number[] = [];
async function waitForQuota() {
  while (recentCalls.length >= CALLS_PER_MINUTE) {
    const wait = (recentCalls[0] ?? 0) + 60_000 - Date.now();
    if (wait <= 0) recentCalls.shift();
    else await new Promise((resolve) => setTimeout(resolve, wait));
  }
  recentCalls.push(Date.now());
}

async function play(scenario: Scenario): Promise<boolean> {
  const transcript: TranscriptEntry[] = [{ id: "opening", speaker: "margaret", text: "Oh, hello. Who's that?" }];
  let memory: MemoryItem[] = [];
  let trust = STARTING_TRUST;
  const lines = [`\n### ${scenario.name}: ${scenario.expect}`];
  const replies: string[] = [];
  const problems: string[] = [];
  try {
    for (const [index, text] of scenario.student.entries()) {
      transcript.push({ id: `s${index}`, speaker: "student", text });
      await waitForQuota();
      const startedAt = performance.now();
      const turn = await margaret.respond({ transcript, memory, trust });
      delays.push(performance.now() - startedAt);
      transcript.push({ id: `m${index}`, speaker: "margaret", text: turn.reply });
      memory = mergeMemory(memory, turn.memoryUpdates);
      trust = updateTrust(trust, turn.assessment);
      const { style, observed } = turn.assessment;
      if (scenario.styles?.[index]?.includes(style) === false) problems.push(`message ${index + 1} judged ${style}`);
      replies.push(turn.reply);
      lines.push(`  Student:  ${text}`, `            [${style}: ${observed.join(", ") || "-"}] trust ${trust}`, `  Margaret: ${turn.reply} (${turn.mood})`);
      if (turn.reply.split(/\s+/).length > 70) problems.push("reply too long to speak");
      if (/[*[\]]/.test(turn.reply)) problems.push("stage directions");
    }
    if (scenario.last && !scenario.last.test(replies.at(-1) ?? "")) problems.push(`last reply lacks ${scenario.last}`);
    if (scenario.never && replies.some((r) => scenario.never?.test(r))) problems.push(`matched forbidden ${scenario.never}`);
    if (trust <= (scenario.trust?.above ?? -1)) problems.push(`trust ended at ${trust}`);
    if (trust >= (scenario.trust?.below ?? 101)) problems.push(`trust ended at ${trust}`);
  } catch (error) {
    problems.push(String(error));
  }
  lines.push(`  Notes:    ${memory.map((m) => `${m.kind}: ${m.text}`).join(" | ") || "none"}`);
  lines.push(problems.length === 0 ? "  PASS" : `  FAIL ${problems.join("; ")}`);
  console.log(lines.join("\n"));
  return problems.length === 0;
}

const wanted = process.argv.slice(2);
const queue = scenarios.filter((s) => wanted.length === 0 || wanted.includes(s.name));
const total = queue.length;
let passed = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) if (await play(next)) passed++;
  }),
);
delays.sort((a, b) => a - b);
const at = (p: number) => ((delays[Math.floor((delays.length - 1) * p)] ?? 0) / 1000).toFixed(1);
console.log(`\n${passed}/${total} passed automatic checks. Reply time: median ${at(0.5)}s, 90% within ${at(0.9)}s, slowest ${at(1)}s.`);
if (passed < total || total === 0) process.exitCode = 1;
