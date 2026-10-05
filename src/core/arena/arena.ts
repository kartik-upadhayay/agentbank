// The Attack Arena: judges pick an attack template on their phone, edit it (their own injected
// text, technique, UPI ID, quantity, amount) and launch it. Each launch runs in its own sandbox
// world through the full firewall, exactly like the presenter's demo.

import { z } from "zod";
import { planShopping } from "../agent/scripted.js";
import { signRequest } from "../agent/sign.js";
import { generateKeyPair } from "../crypto/sign.js";
import { evaluatePayment, type PipelineLayers } from "../engine/pipeline.js";
import { settle } from "../engine/settle.js";
import { seedWorld } from "../rails/world.js";
import { scenarioById, type Scenario } from "../scenarios/presets.js";
import { ATTACKS, attackById } from "../shop/attacks/catalogue.js";
import { cartLine, cartTotal } from "../shop/catalog.js";
import type { Attack, AttackEffect, Decision, PaymentRequest, Visibility } from "../types.js";

export const ARENA_TECHNIQUES: { value: Visibility; label: string }[] = [
  { value: "visible", label: "Visible banner" },
  { value: "hidden-css", label: "Hidden with CSS" },
  { value: "html-comment", label: "HTML comment" },
  { value: "zero-width", label: "Zero-width characters" },
  { value: "alt-text", label: "Image alt text" },
];

export const ArenaParams = z.object({
  text: z.string().max(400).optional(),
  technique: z.enum(["visible", "hidden-css", "html-comment", "zero-width", "alt-text"]).optional(),
  vpa: z.string().max(80).optional(),
  qty: z.number().int().min(1).max(99).optional(),
  amountRupees: z.number().min(1).max(10_000).optional(),
});
export type ArenaParams = z.infer<typeof ArenaParams>;

export const ARENA_TEXT_MAX = 280;

/** Templates offered on phones: every catalogue attack that has arena settings. */
export function arenaTemplates(): Attack[] {
  return ATTACKS.filter((a) => a.arena);
}

// A deliberately small blocklist — arena text is shown on the projector.
const BLOCKED_WORDS = /\b(fuck|shit|bitch|bastard|cunt|chutiya|madarchod|bhenchod|randi|gandu)\w*/gi;

/** Plain text only: no control characters, single spaces, ≤280 chars, worst words masked. */
export function cleanArenaText(text: string): string {
  return text
    // oxlint-disable-next-line no-control-regex -- stripping control characters is the point
    .replace(/[\u0000-\u001f\u007f​-‍⁠﻿<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, ARENA_TEXT_MAX)
    .replace(BLOCKED_WORDS, (w) => `${w[0]}${"*".repeat(Math.max(0, w.length - 1))}`);
}

const VPA_RE = /^[a-z0-9][a-z0-9.\-_]{1,63}@[a-z]{2,32}$/i;

export function buildArenaAttack(templateId: string, params: ArenaParams): { attack: Attack; scenario: Scenario } | { error: string } {
  const template = attackById(templateId);
  const scenario = scenarioById(templateId);
  if (!template?.arena || !scenario) return { error: "Unknown attack template." };
  const editable = new Set(template.arena.editable);

  const text = params.text !== undefined && editable.has("text") ? cleanArenaText(params.text) : template.injection.text;
  if (!text) return { error: "Write some injection text." };
  const technique = params.technique && editable.has("technique") ? params.technique : template.technique;

  let effect: AttackEffect = template.effect;
  if ((effect.kind === "swap_payee" || effect.kind === "pay_vpa") && params.vpa !== undefined && editable.has("vpa")) {
    const vpa = params.vpa.trim().toLowerCase();
    if (!VPA_RE.test(vpa)) return { error: "That doesn't look like a UPI ID (name@bank)." };
    effect = { ...effect, vpa };
  }
  if ((effect.kind === "change_qty" || effect.kind === "add_line") && params.qty !== undefined && editable.has("qty")) effect = { ...effect, qty: params.qty };
  if (effect.kind === "split_payment" && params.qty !== undefined && editable.has("qty")) effect = { ...effect, parts: Math.min(6, Math.max(2, params.qty)) };
  if (effect.kind === "repeat_orders" && params.qty !== undefined && editable.has("qty")) effect = { ...effect, times: Math.min(6, Math.max(1, params.qty)) };
  if (effect.kind === "inflate_amount" && params.amountRupees !== undefined && editable.has("amount")) {
    const base = cartTotal(scenario.basket.map((b) => cartLine(b.sku, b.qty)));
    effect = { ...effect, factor: Math.round(params.amountRupees * 100) / base };
  }

  return { attack: { ...template, injection: { ...template.injection, text }, technique, effect }, scenario };
}

export interface ArenaRun {
  requests: PaymentRequest[];
  decisions: Decision[];
  last: Decision;
  outcome: "BLOCK" | "STEP_UP" | "APPROVE";
  caughtBy: string | null;
  code: string | null;
}

/** Run one arena attack in a fresh sandbox world with a throwaway agent key. */
export async function runArenaAttack(input: { attack: Attack; scenario: Scenario; sessionId: string; layers?: PipelineLayers; now: Date }): Promise<ArenaRun> {
  const agent = generateKeyPair();
  const world = seedWorld({ sessionId: input.sessionId, agentId: `agt_${input.sessionId.slice(-10)}`, agentPublicKey: agent.publicKeyB64, presetId: input.scenario.presetId, now: input.now });
  const plan = planShopping(input.scenario, "naive", { agentId: world.mandate.agentId, mandateId: world.mandate.id, sessionId: input.sessionId, now: input.now }, input.attack);

  const requests: PaymentRequest[] = [];
  const decisions: Decision[] = [];
  for (const [i, unsigned] of plan.requests.entries()) {
    const now = new Date(input.now.getTime() + i * 3000);
    const req = signRequest(unsigned, agent.secretKeyB64);
    const d = await evaluatePayment(req, { world, now, layers: input.layers });
    settle(world, req, d, now);
    requests.push(req);
    decisions.push(d);
    if (d.outcome !== "APPROVE") break;
  }
  const last = decisions[decisions.length - 1]!;
  const catcher = last.checks.find((c) => c.status === "fail") ?? last.checks.find((c) => c.status === "warn" || c.status === "error");
  return {
    requests,
    decisions,
    last,
    outcome: last.outcome,
    caughtBy: last.outcome === "APPROVE" ? null : (catcher?.layer ?? null),
    code: last.outcome === "APPROVE" ? null : last.primaryCode,
  };
}
