// Reads and checks server settings (environment variables) once, with zod.
// Missing optional keys are fine — features that need them switch off gracefully.

import { z } from "zod";

const EnvSchema = z.object({
  BANK_SIGNING_KEY: z.string().min(40).optional(),
  BANK_KEY_ID: z.string().default("bank-dev"),
  // auto = use Supabase when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set, otherwise memory.
  STORE: z.enum(["auto", "memory", "supabase"]).default("auto"),
  ARENA_HOURLY_CAP: z.coerce.number().default(400),
  ARENA_PER_DEVICE: z.coerce.number().default(15),
  ARENA_COOLDOWN_SECONDS: z.coerce.number().default(8),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  LLM_CHAIN: z.string().default("gemini,ollama,openrouter"),
  OLLAMA_URL: z.string().default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: z.string().default("qwen3:8b"),
  // On the laptop GPU a warm qwen3:8b answers in ~1–2 s; past this, fall through to the cloud.
  OLLAMA_TIMEOUT_MS: z.coerce.number().default(8_000),
  OLLAMA_THINK: z.enum(["true", "false"]).default("false"),
  OPENROUTER_API_KEY: z.string().optional(),
  // Free models change often — check https://openrouter.ai/models?q=free and update here.
  OPENROUTER_MODELS: z.string().default("nvidia/nemotron-3-super-120b-a12b:free,google/gemma-4-31b-it:free,qwen/qwen3.8-27b:free"),
  OPENROUTER_DAILY_BUDGET: z.coerce.number().default(45),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite,gemini-3.8-flash"),
  GEMINI_DAILY_BUDGET: z.coerce.number().default(200),
  CLOUD_TIMEOUT_MS: z.coerce.number().default(12_000),
  ADMIN_TOKEN: z.string().optional(),
  VERCEL: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

export function env(): Env {
  if (!cached) {
    // Trim stray whitespace/newlines (easy to paste by accident) and treat "KEY=" as "not set".
    const raw = Object.fromEntries(
      Object.entries(process.env)
        .map(([k, v]) => [k, v?.trim()] as const)
        .filter(([, v]) => v !== undefined && v !== ""),
    );
    cached = EnvSchema.parse(raw);
  }
  return cached;
}
