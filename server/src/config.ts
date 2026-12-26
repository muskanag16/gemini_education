import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.env"), quiet: true });

const providerName = z.enum(["gemini", "groq", "ollama"]);

const list = z.string().transform((value) => value.split(",").map((item) => item.trim()).filter(Boolean));

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  AI_PROVIDERS: list.pipe(z.array(providerName)).prefault("gemini,groq"),
  SAFETY_PROVIDERS: list.pipe(z.array(providerName)).prefault("groq,gemini"),
  GEMINI_API_KEY: z.string().trim().default(""),
  GEMINI_MODEL: list.prefault("gemini-3.5-flash-lite,gemini-3.6-flash,gemini-3.1-flash-lite"),
  GROQ_API_KEY: z.string().trim().default(""),
  GROQ_MODEL: z.string().default("openai/gpt-oss-120b"),
  OLLAMA_BASE_URL: z.url().default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: z.string().trim().default(""),
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid server configuration:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
