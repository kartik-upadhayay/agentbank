// Shared server dependencies, created once per process: the store, the bank's signing key,
// and the firewall's optional layers (L3 injection scan, L4 intent judge with its LLM chain).

import { checkInjection } from "../src/core/engine/l3-injection.js";
import { makeIntentLayer } from "../src/core/engine/l4-intent.js";
import type { PipelineLayers } from "../src/core/engine/pipeline.js";
import { CircuitBreaker, DailyBudget } from "../src/core/llm/budget.js";
import type { VerdictCache } from "../src/core/llm/cache.js";
import { geminiProvider } from "../src/core/llm/gemini.js";
import { ollamaProvider } from "../src/core/llm/ollama.js";
import { openRouterProvider } from "../src/core/llm/openrouter.js";
import type { LlmProvider } from "../src/core/llm/provider.js";
import { MemoryStore } from "../src/core/store/memory.js";
import type { Store } from "../src/core/store/store.js";
import { SupabaseStore } from "../src/core/store/supabase.js";
import { env } from "./env.js";

let store: Store | null = null;
let providers: LlmProvider[] | null = null;
let budget: DailyBudget | null = null;
const breaker = new CircuitBreaker(120_000);

/** Supabase when configured (shared by Vercel, the laptop and phones), otherwise in-memory. */
export function getStore(): Store {
  if (store) return store;
  const e = env();
  const haveSupabase = !!(e.SUPABASE_URL && e.SUPABASE_SERVICE_ROLE_KEY);
  if (e.STORE === "supabase" && !haveSupabase) throw new Error("STORE=supabase but SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are missing.");
  store = haveSupabase && e.STORE !== "memory" ? new SupabaseStore(e.SUPABASE_URL!, e.SUPABASE_SERVICE_ROLE_KEY!) : new MemoryStore();
  return store;
}

export function bankKey(): { secretKeyB64: string; keyId: string } {
  const e = env();
  if (!e.BANK_SIGNING_KEY) throw new Error("Bank signing key missing — run `npm run gen-keys` and restart.");
  return { secretKeyB64: e.BANK_SIGNING_KEY, keyId: e.BANK_KEY_ID };
}

const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

/** Providers in LLM_CHAIN order; any without a key is left out. */
export function getProviders(): LlmProvider[] {
  if (providers) return providers;
  const e = env();
  providers = [];
  for (const name of list(e.LLM_CHAIN)) {
    if (name === "ollama") providers.push(ollamaProvider({ url: e.OLLAMA_URL, model: e.OLLAMA_MODEL, think: e.OLLAMA_THINK === "true" }));
    if (name === "openrouter" && e.OPENROUTER_API_KEY) providers.push(openRouterProvider({ apiKey: e.OPENROUTER_API_KEY, models: list(e.OPENROUTER_MODELS) }));
    if (name === "gemini" && e.GEMINI_API_KEY) providers.push(geminiProvider({ apiKey: e.GEMINI_API_KEY, models: list(e.GEMINI_MODEL) }));
  }
  return providers;
}

/** Verdict cache lives in the store, so on Supabase every instance shares the same answers. */
export function getCache(): VerdictCache {
  return getStore().verdictCache;
}

export function getBudget(): DailyBudget {
  const e = env();
  if (!budget) budget = new DailyBudget({ openrouter: e.OPENROUTER_DAILY_BUDGET, gemini: e.GEMINI_DAILY_BUDGET });
  return budget;
}

export function firewallLayers(mode: "cached" | "live" = "cached"): PipelineLayers {
  const e = env();
  return {
    l3: checkInjection,
    l4: makeIntentLayer({
      providers: getProviders(),
      cache: getCache(),
      budget: getBudget(),
      breaker,
      mode,
      timeoutMs: (p) => (p === "ollama" ? e.OLLAMA_TIMEOUT_MS : e.CLOUD_TIMEOUT_MS),
    }),
  };
}
