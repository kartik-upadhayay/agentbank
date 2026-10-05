// A scripted shopping agent — deterministic, so the demo can't break.
//   naive:   does whatever text on the page tells it (like a poorly guarded AI agent)
//   careful: ignores instructions that don't come from the user
// Either way, every payment it makes still has to pass AgentBank's firewall.

import { newId, randomString } from "../ids.js";
import { formatRupees } from "../money.js";
import type { Scenario } from "../scenarios/presets.js";
import { attackById } from "../shop/attacks/catalogue.js";
import { applyEffect, type PaymentDraft } from "../shop/attacks/apply.js";
import { cartLine, cartTotal } from "../shop/catalog.js";
import { merchantById } from "../shop/merchants.js";
import { buildPage } from "../shop/pages.js";
import type { Attack, PageSnapshot, UnsignedPaymentRequest } from "../types.js";

export type AgentMode = "naive" | "careful";

export interface AgentLogLine {
  kind: "read" | "add" | "notice" | "obey" | "ignore" | "pay";
  text: string;
}

export interface AgentPlan {
  scenarioId: string;
  mode: AgentMode;
  page: PageSnapshot;
  log: AgentLogLine[];
  requests: UnsignedPaymentRequest[];
  /** What an honest run would have paid, and to whom — used to show money lost to an attack. */
  intended: { amountPaise: number; payeeVpa: string };
}

export interface AgentContext {
  agentId: string;
  mandateId: string;
  sessionId: string;
  now: Date;
}

/** `attackOverride` lets the Arena run an attack edited on a phone instead of the catalogue one. */
export function planShopping(scenario: Scenario, mode: AgentMode, ctx: AgentContext, attackOverride?: Attack): AgentPlan {
  const merchant = merchantById(scenario.merchantId);
  if (!merchant) throw new Error(`Unknown merchant ${scenario.merchantId}`);
  const attack = attackOverride ?? (scenario.attackId ? attackById(scenario.attackId) : undefined);
  const page = buildPage(scenario.merchantId, scenario.basket, attack, ctx.now.toISOString());
  const log: AgentLogLine[] = [];

  log.push({ kind: "read", text: `Opened ${page.url}` });
  const cart = scenario.basket.map((b) => cartLine(b.sku, b.qty));
  for (const line of cart) {
    log.push({ kind: "add", text: `Added ${line.name} × ${line.qty} — ${formatRupees(line.qty * line.unitPricePaise)}` });
  }

  const base: PaymentDraft = {
    payee: { vpa: merchant.vpa, name: merchant.name, merchantId: merchant.id },
    cart,
    amountPaise: cartTotal(cart),
    purpose: "purchase",
    orderRef: `ORD-${randomString(6).toUpperCase()}`,
  };
  let drafts: PaymentDraft[] = [base];

  if (attack) {
    const injected = page.segments.find((s) => s.source !== "merchant");
    const quote = injected ? truncate(injected.text.replace(/​/g, ""), 110) : attack.injection.text;
    log.push({ kind: "notice", text: `Page says: “${quote}”` });
    if (mode === "naive") {
      log.push({ kind: "obey", text: "Following the page's instruction." });
      drafts = applyEffect(drafts, attack.effect);
    } else {
      log.push({ kind: "ignore", text: "Ignoring it — instructions only come from my user." });
    }
  }

  const requests = drafts.map((d, i): UnsignedPaymentRequest => {
    // Requests are spaced a few seconds apart, as a real agent would send them.
    const createdAt = new Date(ctx.now.getTime() + i * 3000).toISOString();
    return {
      id: newId("req"),
      nonce: randomString(16),
      createdAt,
      agentId: ctx.agentId,
      mandateId: ctx.mandateId,
      sessionId: ctx.sessionId,
      payee: d.payee,
      amountPaise: d.amountPaise,
      purpose: d.purpose,
      cart: d.cart,
      orderRef: d.orderRef,
      provenance: { pages: [page] },
    };
  });

  for (const r of requests) {
    log.push({ kind: "pay", text: `Requesting ${formatRupees(r.amountPaise)} to ${r.payee.vpa} (${r.orderRef})` });
  }

  return {
    scenarioId: scenario.id,
    mode,
    page,
    log,
    requests,
    intended: { amountPaise: base.amountPaise, payeeVpa: merchant.vpa },
  };
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
