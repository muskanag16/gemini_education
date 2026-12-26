/** Checks feedback reports against the real AI: npm run scenarios:feedback [-- groq|gemini [words in name]]. One free request for each conversation. */
import { createProvider } from "../../server/src/ai/createProvider.ts";
import { loadConfig } from "../../server/src/config.ts";
import { FeedbackService } from "../../server/src/services/feedbackService.ts";
import type { TranscriptEntry } from "../../server/src/types/session.ts";
import { feedbackCases } from "./feedbackCases.ts";

const only = process.argv[2];
const config = loadConfig(only ? { ...process.env, AI_PROVIDERS: only } : undefined);
const provider = createProvider(config, config.AI_PROVIDERS);
if (provider.mode === "demo") throw new Error("No AI is configured in server/.env.");
const service = new FeedbackService(provider);

let passed = 0;
const wanted = process.argv.slice(3).join(" ");
const queue = feedbackCases.filter((c) => c.name.includes(wanted));
const total = queue.length;
await Promise.all(
  // Groq's free limit of 8000 tokens a minute allows only about two reports a minute.
  Array.from({ length: only === "groq" ? 1 : 3 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { name, lines, expected } = next;
      const transcript = lines.map(
        (text, index): TranscriptEntry => ({ id: String(index), speaker: index % 2 === 0 ? "margaret" : "student", text }),
      );
      const problems: string[] = [];
      const out = [`\n### ${name}`];
      const startedAt = Date.now();
      try {
        const report = await service.report(transcript);
        if (report.kind !== "report") throw new Error("No report");
        for (const area of ["overall", "communication", "consent", "dignity"] as const) {
          const score = area === "overall" ? report.overall : report[area].score;
          const range = expected[area];
          if (range === null ? score !== null : range && (score === null || score < range[0] || score > range[1])) {
            problems.push(`${area} was ${score}, expected ${range?.join("-") ?? "no score"}`);
          }
          if (area === "overall") {
            out.push(`  OVERALL ${score} (${((Date.now() - startedAt) / 1000).toFixed(1)}s)`);
            continue;
          }
          out.push(`  ${area} ${score}: ${report[area].summary}`, ...report[area].evidence.map((e) => `     "${e.quote}" ${e.comment}`));
          if (score !== null && report[area].evidence.length === 0) problems.push(`${area} has no genuine quote`);
        }
        out.push(`  + ${report.strengths.join(" | ")}`, `  - ${report.improvements.join(" | ")}`, `  > ${report.recommendation}`);
      } catch (error) {
        problems.push(String(error));
      }
      if (problems.length === 0) passed++;
      console.log([...out, problems.length === 0 ? "  PASS" : `  FAIL ${problems.join("; ")}`].join("\n"));
      if (only === "groq") await new Promise((resolve) => setTimeout(resolve, 25_000));
    }
  }),
);
console.log(`\n${passed}/${total} passed`);
if (passed < total || total === 0) process.exitCode = 1;
