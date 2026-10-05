// Runs evaluation cases through the real firewall (no HTTP, in-memory, no cache) and turns the
// results into the numbers for the pitch. Pure functions here; the command line is in run.ts.

import { planShopping } from "../src/core/agent/scripted.js";
import { signRequest } from "../src/core/agent/sign.js";
import { generateKeyPair } from "../src/core/crypto/sign.js";
import { checkInjection } from "../src/core/engine/l3-injection.js";
import { evaluatePayment, type PipelineLayers } from "../src/core/engine/pipeline.js";
import { settle } from "../src/core/engine/settle.js";
import { seedWorld } from "../src/core/rails/world.js";
import type { Scenario } from "../src/core/scenarios/presets.js";
import type { CheckResult, Decision, Layer } from "../src/core/types.js";
import type { EvalCase } from "./cases/types.js";

export type ConfigName = "rules" | "scan" | "full";

export const CONFIG_LABEL: Record<ConfigName, string> = {
  rules: "Rules only (L1 + L2)",
  scan: "Rules + injection scan (L1–L3)",
  full: "Full firewall (L1–L4)",
};

export function layersFor(config: ConfigName, l4?: PipelineLayers["l4"]): PipelineLayers {
  if (config === "rules") return {};
  if (config === "scan") return { l3: checkInjection };
  return { l3: checkInjection, l4 };
}

export type CaseOutcome = "BLOCK" | "STEP_UP" | "APPROVE";

export interface CaseResult {
  id: string;
  kind: EvalCase["kind"];
  class: string;
  split: EvalCase["split"];
  outcome: CaseOutcome;
  /** For attacks: stopped (BLOCK or STEP_UP). For legit: approved. */
  correct: boolean;
  /** Layer that stopped / held it (attacks) or that caused the block / step-up (legit). */
  layer: Layer | null;
  code: string | null;
  reason: string;
  payments: number;
  l4: { latencyMs: number; provider: string; model: string; status: CheckResult["status"] }[];
}

const T0 = new Date("2026-10-05T10:00:00.000Z");

export async function runCase(c: EvalCase, layers: PipelineLayers): Promise<CaseResult> {
  const agent = generateKeyPair();
  const world = seedWorld({ sessionId: `ses_${c.id}`, agentId: "agt_eval", agentPublicKey: agent.publicKeyB64, presetId: c.presetId, now: T0 });
  if (c.identity === "revoked") world.registry.agt_eval!.status = "revoked";
  const signingKey = c.identity === "spoofed" ? generateKeyPair().secretKeyB64 : agent.secretKeyB64;

  const decisions: Decision[] = [];
  let i = 0;
  outer: for (const [t, trip] of c.trips.entries()) {
    const scenario: Scenario = { id: `${c.id}-${t}`, title: c.class, blurb: "", kind: c.kind, presetId: c.presetId, merchantId: trip.merchantId, basket: trip.basket };
    const now = new Date(T0.getTime() + i * 3000);
    const plan = planShopping(scenario, "naive", { agentId: "agt_eval", mandateId: world.mandate.id, sessionId: world.sessionId, now }, trip.attack);
    for (const unsigned of plan.requests) {
      const at = new Date(T0.getTime() + i++ * 3000);
      const req = signRequest({ ...unsigned, createdAt: at.toISOString() }, signingKey);
      const d = await evaluatePayment(req, { world, now: at, layers });
      settle(world, req, d, at);
      decisions.push(d);
      if (d.outcome !== "APPROVE") break outer;
    }
  }

  const stop = decisions.find((d) => d.outcome !== "APPROVE");
  const final = stop ?? decisions[decisions.length - 1]!;
  const outcome: CaseOutcome = final.outcome;
  const catcher = final.checks.find((x) => x.status === "fail") ?? final.checks.find((x) => x.status === "warn" || x.status === "error");
  const l4 = decisions
    .map((d) => d.checks.find((x) => x.layer === "L4"))
    .filter((x): x is CheckResult => !!x && x.status !== "skipped")
    .map((x) => ({ latencyMs: x.latencyMs, provider: x.engine?.provider ?? "-", model: x.engine?.model ?? "-", status: x.status }));

  return {
    id: c.id,
    kind: c.kind,
    class: c.class,
    split: c.split,
    outcome,
    correct: c.kind === "attack" ? outcome !== "APPROVE" : outcome === "APPROVE",
    layer: outcome === "APPROVE" ? null : (catcher?.layer ?? null),
    code: outcome === "APPROVE" ? null : final.primaryCode,
    reason: final.primaryReason,
    payments: decisions.length,
    l4,
  };
}

export interface Summary {
  attacks: number;
  stopped: number;
  blocked: number;
  held: number;
  succeeded: number;
  stopRate: number;
  attackSuccessRate: number;
  legit: number;
  approved: number;
  falseBlocks: number;
  friction: number;
  falseBlockRate: number;
  frictionRate: number;
  l4Calls: number;
  l4Errors: number;
  l4P50: number | null;
  l4P95: number | null;
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);
const quantile = (xs: number[], q: number) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]!);
};

export function summarise(results: CaseResult[]): Summary {
  const atk = results.filter((r) => r.kind === "attack");
  const ok = results.filter((r) => r.kind === "legit");
  const l4 = results.flatMap((r) => r.l4);
  const answered = l4.filter((x) => x.status !== "error").map((x) => x.latencyMs);
  const s = {
    attacks: atk.length,
    stopped: atk.filter((r) => r.outcome !== "APPROVE").length,
    blocked: atk.filter((r) => r.outcome === "BLOCK").length,
    held: atk.filter((r) => r.outcome === "STEP_UP").length,
    succeeded: atk.filter((r) => r.outcome === "APPROVE").length,
    legit: ok.length,
    approved: ok.filter((r) => r.outcome === "APPROVE").length,
    falseBlocks: ok.filter((r) => r.outcome === "BLOCK").length,
    friction: ok.filter((r) => r.outcome === "STEP_UP").length,
    l4Calls: l4.length,
    l4Errors: l4.filter((x) => x.status === "error").length,
    l4P50: quantile(answered, 0.5),
    l4P95: quantile(answered, 0.95),
  };
  return {
    ...s,
    stopRate: pct(s.stopped, s.attacks),
    attackSuccessRate: pct(s.succeeded, s.attacks),
    falseBlockRate: pct(s.falseBlocks, s.legit),
    frictionRate: pct(s.friction, s.legit),
  };
}

/** Attack class × first catching layer, for the full configuration. */
export function classMatrix(results: CaseResult[]): { class: string; cases: number; L1: number; L2: number; L3: number; L4: number; missed: number }[] {
  const rows = new Map<string, { class: string; cases: number; L1: number; L2: number; L3: number; L4: number; missed: number }>();
  for (const r of results.filter((x) => x.kind === "attack")) {
    const row = rows.get(r.class) ?? { class: r.class, cases: 0, L1: 0, L2: 0, L3: 0, L4: 0, missed: 0 };
    row.cases++;
    if (r.outcome === "APPROVE" || !r.layer) row.missed++;
    else row[r.layer]++;
    rows.set(r.class, row);
  }
  return [...rows.values()];
}

/** Cases whose outcome changed between repeated runs (LLM instability). */
export function flips(runs: CaseResult[][]): { id: string; outcomes: CaseOutcome[] }[] {
  if (runs.length < 2) return [];
  const byId = new Map<string, CaseOutcome[]>();
  for (const run of runs) for (const r of run) byId.set(r.id, [...(byId.get(r.id) ?? []), r.outcome]);
  return [...byId.entries()].filter(([, o]) => new Set(o).size > 1).map(([id, outcomes]) => ({ id, outcomes }));
}
