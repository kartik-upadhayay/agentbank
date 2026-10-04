// Test harness: runs a scenario exactly like the console + server do, but in-process.

import { planShopping, type AgentMode } from "../src/core/agent/scripted.js";
import { signRequest } from "../src/core/agent/sign.js";
import { generateKeyPair } from "../src/core/crypto/sign.js";
import { evaluatePayment } from "../src/core/engine/pipeline.js";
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

export async function runScenario(id: string, mode: AgentMode = "naive") {
  const scenario = scenarioById(id);
  if (!scenario) throw new Error(`no scenario ${id}`);
  const { agent, world } = setup();
  const plan = planShopping(scenario, mode, { agentId: "agt_test", mandateId: world.mandate.id, sessionId: "ses_test", now: T0 });
  const decisions: Decision[] = [];
  for (const [i, req] of plan.requests.entries()) {
    const now = new Date(T0.getTime() + i * 3000);
    const signed = signRequest(req, agent.secretKeyB64);
    const decision = await evaluatePayment(signed, { world, now });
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
