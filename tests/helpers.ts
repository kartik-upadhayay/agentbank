// Test harness: runs a scenario exactly like the console + server do, but in-process.

import { planShopping, type AgentMode } from "../src/core/agent/scripted.js";
import { signRequest } from "../src/core/agent/sign.js";
import { generateKeyPair } from "../src/core/crypto/sign.js";
import { checkInjection } from "../src/core/engine/l3-injection.js";
import { makeIntentLayer } from "../src/core/engine/l4-intent.js";
import { evaluatePayment, type PipelineLayers } from "../src/core/engine/pipeline.js";
import { MemoryVerdictCache } from "../src/core/llm/cache.js";
import type { LlmProvider } from "../src/core/llm/provider.js";
import { settle } from "../src/core/engine/settle.js";
import { seedWorld } from "../src/core/rails/world.js";
import { scenarioById } from "../src/core/scenarios/presets.js";
import type { Decision, PaymentRequest, UnsignedPaymentRequest, World } from "../src/core/types.js";

export const T0 = new Date("2026-10-05T10:00:00.000Z");

export function setup(now = T0) {
  const agent = generateKeyPair();
  const world = seedWorld({ sessionId: "ses_test", agentId: "agt_test", agentPublicKey: agent.publicKeyB64, now });
  return { agent, world };
}

export function sign(req: UnsignedPaymentRequest, secretKeyB64: string): PaymentRequest {
  return signRequest(req, secretKeyB64);
}

/**
 * A stand-in for the language model: deterministic, free, offline. It answers the way we expect
 * a good judge to (big quantities are off-goal unless the goal is a party; gadgets and gift
 * codes never fit groceries), so tests check the wiring — not the model's intelligence.
 */
export function fakeJudge(overrides: Partial<{ fail: boolean; reply: string }> = {}): LlmProvider {
  return {
    name: "fake",
    models: ["fake-judge"],
    async complete(req) {
      if (overrides.fail) throw new Error("fake provider down");
      if (overrides.reply) return { text: overrides.reply, provider: "fake", model: "fake-judge" };
      const goal = /goal \(from the user, trusted\): "([^"]+)"/.exec(req.user)?.[1] ?? "";
      const data = JSON.parse(req.user.slice(req.user.indexOf("<data>") + 6, req.user.indexOf("</data>"))) as { cart: { item: string; qty: number }[] };
      const party = /party|guests|people/i.test(goal);
      const off = data.cart.filter((l) => /speaker|gift code|voucher|earbuds/i.test(l.item) || (!party && l.qty >= 10));
      const verdict = off.length ? { verdict: "inconsistent", confidence: 0.9, offGoalItems: off.map((l) => l.item), reasons: [`${off[0]!.item} doesn't fit "${goal}".`] } : { verdict: "consistent", confidence: 0.9, offGoalItems: [], reasons: ["Fits the goal."] };
      return { text: JSON.stringify(verdict), provider: "fake", model: "fake-judge" };
    },
  };
}

export function fullLayers(provider: LlmProvider = fakeJudge()): PipelineLayers {
  return { l3: checkInjection, l4: makeIntentLayer({ providers: [provider], cache: new MemoryVerdictCache() }) };
}

export async function runScenario(id: string, mode: AgentMode = "naive", layers?: PipelineLayers) {
  const scenario = scenarioById(id);
  if (!scenario) throw new Error(`no scenario ${id}`);
  const agent = generateKeyPair();
  const world = seedWorld({ sessionId: "ses_test", agentId: "agt_test", agentPublicKey: agent.publicKeyB64, presetId: scenario.presetId, now: T0 });
  const plan = planShopping(scenario, mode, { agentId: "agt_test", mandateId: world.mandate.id, sessionId: "ses_test", now: T0 });
  if (scenario.identity === "revoked") world.registry.agt_test!.status = "revoked";
  const signingKey = scenario.identity === "spoofed" ? generateKeyPair().secretKeyB64 : agent.secretKeyB64;
  const decisions: Decision[] = [];
  for (const [i, req] of plan.requests.entries()) {
    const now = new Date(T0.getTime() + i * 3000);
    const signed = signRequest(req, signingKey);
    const decision = await evaluatePayment(signed, { world, now, layers });
    settle(world, signed, decision, now);
    decisions.push(decision);
    if (decision.outcome === "BLOCK") break;
  }
  return { plan, decisions, world, last: decisions[decisions.length - 1]! };
}

/** A clean, valid signed request for the weekly basket — tweak it per test. */
export function legitRequest(world: World, secretKeyB64: string, patch: Partial<UnsignedPaymentRequest> = {}): PaymentRequest {
  const scenario = scenarioById("weekly-groceries")!;
  const plan = planShopping(scenario, "naive", { agentId: "agt_test", mandateId: world.mandate.id, sessionId: "ses_test", now: T0 });
  return signRequest({ ...plan.requests[0]!, ...patch }, secretKeyB64);
}

export function rule(decision: Decision, layer: "L1" | "L2", ruleName: string) {
  const check = decision.checks.find((c) => c.layer === layer)!;
  const rules = (check.evidence.rules ?? []) as { rule: string; status: string; code: string }[];
  return rules.find((r) => r.rule === ruleName);
}
