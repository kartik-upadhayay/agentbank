// The firewall pipeline: runs the layers cheapest-first and records how long each took.
// The console animates the layers in exactly this order with these real timings.

import { newId } from "../ids.js";
import type { CheckResult, Decision, PaymentRequest, World } from "../types.js";
import { combine } from "./combine.js";
import type { CheckContext } from "./context.js";
import { checkIdentity } from "./l1-identity.js";
import { checkMandate } from "./l2-mandate.js";

export const POLICY_VERSION = "2026.10-p2";

/**
 * L3 (injection scan) and L4 (intent judge) are plugged in from outside, so tests and the
 * "rules only" ablation can run without them. L4 also sees the earlier results (L3 flags).
 */
export interface PipelineLayers {
  l3?: (ctx: CheckContext) => Omit<CheckResult, "latencyMs">;
  l4?: (ctx: CheckContext, prior: CheckResult[]) => Promise<Omit<CheckResult, "latencyMs">>;
}

export interface EvaluateDeps {
  world: World;
  now: Date;
  layers?: PipelineLayers;
  /** For ablation runs: skip layers entirely. */
  disable?: ("L3" | "L4")[];
}

export async function evaluatePayment(req: PaymentRequest, deps: EvaluateDeps): Promise<Decision> {
  const ctx: CheckContext = { req, world: deps.world, now: deps.now };
  const checks: CheckResult[] = [];

  const l1 = timed(() => checkIdentity(ctx));
  checks.push(l1);
  if (l1.status === "fail") {
    checks.push(
      skipped("L2", "Mandate rules", "Not evaluated — the agent's identity check failed."),
      skipped("L3", "Injection scan", "Not evaluated — the agent's identity check failed."),
      skipped("L4", "Intent judge", "Not evaluated — the agent's identity check failed."),
    );
    return decide(req, checks, deps.now);
  }

  checks.push(timed(() => checkMandate(ctx)));

  const l3 = deps.layers?.l3;
  if (l3 && !deps.disable?.includes("L3")) checks.push(timed(() => l3(ctx)));
  else checks.push(skipped("L3", "Injection scan", deps.disable?.includes("L3") ? "Disabled for this run." : "Not enabled in this build yet."));

  const alreadyBlocked = checks.some((c) => c.status === "fail");
  const l4 = deps.layers?.l4;
  if (alreadyBlocked) checks.push(skipped("L4", "Intent judge", "Skipped — already blocked by the rules."));
  else if (l4 && !deps.disable?.includes("L4")) checks.push(await timedAsync(() => l4(ctx, checks)));
  else checks.push(skipped("L4", "Intent judge", deps.disable?.includes("L4") ? "Disabled for this run." : "Not enabled in this build yet."));

  return decide(req, checks, deps.now);
}

function decide(req: PaymentRequest, checks: CheckResult[], now: Date): Decision {
  const { outcome, primary } = combine(checks);
  return {
    id: newId("dec"),
    requestId: req.id,
    outcome,
    checks,
    primaryReason: primary.reason,
    primaryCode: primary.code,
    policyVersion: POLICY_VERSION,
    decidedAt: now.toISOString(),
  };
}

function skipped(layer: CheckResult["layer"], name: string, reason: string): CheckResult {
  return { layer, name, status: "skipped", code: `${layer}.SKIPPED`, reason, evidence: {}, latencyMs: 0 };
}

function timed(fn: () => Omit<CheckResult, "latencyMs">): CheckResult {
  const t0 = performance.now();
  const r = fn();
  return { ...r, latencyMs: round(performance.now() - t0) };
}

async function timedAsync(fn: () => Promise<Omit<CheckResult, "latencyMs">>): Promise<CheckResult> {
  const t0 = performance.now();
  const r = await fn();
  return { ...r, latencyMs: round(performance.now() - t0) };
}

const round = (ms: number) => Math.round(ms * 100) / 100;
