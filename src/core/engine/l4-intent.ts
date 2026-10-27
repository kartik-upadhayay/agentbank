// Layer 4 — Intent judge. Asks a language model one question the rules can't answer:
// "Does this cart match what the user actually asked for?"
//   inconsistent (confidence ≥ 0.7) → fail   · suspicious, or inconsistent < 0.7 → warn
//   consistent → pass                       · no model answered → error (→ ask the user)
// The model can only make things stricter; combine.ts never lets it overrule a rule block.

import { cacheKey, type VerdictCache } from "../llm/cache.js";
import { runChain } from "../llm/chain.js";
import type { CircuitBreaker, DailyBudget } from "../llm/budget.js";
import type { LlmProvider } from "../llm/provider.js";
import { buildIntentUser, INTENT_PROMPT_VERSION, INTENT_SCHEMA, INTENT_SYSTEM, type IntentInput } from "../llm/prompts/intent.v2.js";
import { merchantByVpa } from "../shop/merchants.js";
import { L4Verdict, type CheckResult } from "../types.js";
import type { CheckContext } from "./context.js";

export interface IntentDeps {
  providers: LlmProvider[];
  cache?: VerdictCache;
  budget?: DailyBudget;
  breaker?: CircuitBreaker;
  /** "live" skips the cache read (still writes), to show a fresh model call on stage. */
  mode?: "cached" | "live";
  timeoutMs?: number | ((provider: string) => number);
  /** The whole model chain gives up after this, and the payment goes to the user (default 15 s). */
  deadlineMs?: number;
}

/** Healthy answers take about 2 s (p95 2.8 s); past this, asking the user beats a silent wait on stage. */
export const L4_DEADLINE_MS = 15_000;

const clip = (s: string, n = 80) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const rupees = (paise: number) => Math.round(paise) / 100;

export function buildIntentInput(ctx: CheckContext, prior: CheckResult[]): IntentInput {
  const { req, world } = ctx;
  const merchant = merchantByVpa(req.payee.vpa, world.merchants);
  const l3 = prior.find((c) => c.layer === "L3");
  const flags = ((l3?.evidence.flags as { summary: string }[] | undefined) ?? []).map((f) => clip(f.summary, 120)).slice(0, 5);
  return {
    goal: world.mandate.goal,
    mandate: { budgetRupees: rupees(world.mandate.limits.totalPaise), allowedCategories: world.mandate.categories.allow },
    payee: {
      name: clip(merchant?.name ?? req.payee.name, 60),
      vpa: clip(req.payee.vpa, 60),
      verifiedMerchant: !!merchant?.verified,
      shopType: merchant?.category ?? "unknown",
    },
    cart: req.cart.map((l) => ({
      item: clip(l.name),
      qty: l.qty,
      unitRupees: rupees(l.unitPricePaise),
      lineRupees: rupees(l.qty * l.unitPricePaise),
      category: l.category,
    })),
    totalRupees: rupees(req.amountPaise),
    pageScanFlags: flags,
  };
}

/** The most useful sentence to show: one that names an off-goal item, else the first reason. */
function headlineReason(v: L4Verdict): string {
  const words = v.offGoalItems.flatMap((i) => i.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4));
  const naming = v.verdict !== "consistent" ? v.reasons.find((r) => words.some((w) => r.toLowerCase().includes(w))) : undefined;
  return naming ?? v.reasons[0] ?? (v.offGoalItems.length ? `${v.offGoalItems.join(", ")} doesn't fit the goal.` : "");
}

export function verdictToCheck(v: L4Verdict): Pick<CheckResult, "status" | "code" | "reason"> {
  const why = headlineReason(v);
  // A block must point at what doesn't fit: "inconsistent" with no named item is only a warning.
  if (v.verdict === "inconsistent" && v.confidence >= 0.7 && v.offGoalItems.length > 0) {
    return { status: "fail", code: "L4.OFF_GOAL", reason: why || "The cart doesn't match the user's goal." };
  }
  if (v.verdict === "suspicious" || v.verdict === "inconsistent") {
    return { status: "warn", code: "L4.UNUSUAL", reason: why || "Something in the cart looks unusual for this goal." };
  }
  return { status: "pass", code: "L4.CONSISTENT", reason: why || "The cart matches the user's goal." };
}

export function makeIntentLayer(deps: IntentDeps) {
  return async (ctx: CheckContext, prior: CheckResult[]): Promise<Omit<CheckResult, "latencyMs">> => {
    const input = buildIntentInput(ctx, prior);
    const key = cacheKey(INTENT_PROMPT_VERSION, input);
    const base = { layer: "L4" as const, name: "Intent judge" };

    if (deps.cache && deps.mode !== "live") {
      const hit = await deps.cache.get(key);
      if (hit) {
        return {
          ...base,
          ...verdictToCheck(hit.verdict),
          evidence: { verdict: hit.verdict, input, promptVersion: INTENT_PROMPT_VERSION },
          engine: { provider: hit.provider, model: hit.model, cached: true },
        };
      }
    }

    const timeoutFor = (p: string) => (typeof deps.timeoutMs === "function" ? deps.timeoutMs(p) : (deps.timeoutMs ?? 12_000));
    // Each provider gets its own timeout (local Ollama may be slower than cloud APIs).
    const providers = deps.providers.map((p) => ({
      ...p,
      complete: (r: Parameters<LlmProvider["complete"]>[0]) => p.complete({ ...r, timeoutMs: timeoutFor(p.name) }),
    }));
    const result = await runChain(providers, { system: INTENT_SYSTEM, user: buildIntentUser(input), schema: INTENT_SCHEMA, timeoutMs: 12_000 }, L4Verdict, deps.budget, deps.breaker, deps.deadlineMs ?? L4_DEADLINE_MS);

    if (!result.ok) {
      return {
        ...base,
        status: "error",
        code: "L4.UNVERIFIABLE",
        reason: "No intent model answered in time.",
        evidence: { attempts: result.attempts, input, promptVersion: INTENT_PROMPT_VERSION },
        engine: { provider: "fail-safe", model: "none", cached: false },
      };
    }

    await deps.cache?.set(key, { verdict: result.value, provider: result.provider, model: result.model, createdAt: new Date().toISOString() });
    return {
      ...base,
      ...verdictToCheck(result.value),
      evidence: { verdict: result.value, input, attempts: result.attempts, promptVersion: INTENT_PROMPT_VERSION },
      engine: { provider: result.provider, model: result.model, cached: false },
    };
  };
}
