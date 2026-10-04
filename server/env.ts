// Reads and checks server settings (environment variables) once, with zod.
// Missing optional keys are fine — features that need them switch off gracefully.

import { z } from "zod";

const EnvSchema = z.object({
  BANK_SIGNING_KEY: z.string().min(40).optional(),
  BANK_KEY_ID: z.string().default("bank-dev"),
  STORE: z.enum(["memory", "supabase"]).default("memory"),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  LLM_CHAIN: z.string().default("ollama,openrouter,gemini"),
  OLLAMA_URL: z.string().default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: z.string().default("qwen3:8b"),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_MODELS: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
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
