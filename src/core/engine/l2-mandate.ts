// Layer 2 — Mandate rules. Checks the payment against everything the user set:
// payee, categories, amounts, Reserve Pay balance, frequency. Pure rules, under 5 ms.
// Order matters only for which reason is shown first: the most specific explanation leads.

import type { CheckResult, RuleResult } from "../types.js";
import { fail, pass, type CheckContext } from "./context.js";
import { amountRules, stepUpRule } from "./l2/amount.js";
import { cartIntegrityRule } from "./l2/cart-integrity.js";
import { categoryRule, recurringRule } from "./l2/category.js";
import { lookalikeRule, merchantRule } from "./l2/merchant.js";
import { duplicateRule, velocityRules } from "./l2/velocity.js";

export function checkMandate(ctx: CheckContext): Omit<CheckResult, "latencyMs"> {
  const rules: RuleResult[] = [
    mandateActiveRule(ctx),
    lookalikeRule(ctx),
    ...merchantRule(ctx),
    recurringRule(ctx),
    categoryRule(ctx),
    ...cartIntegrityRule(ctx),
    duplicateRule(ctx),
    ...amountRules(ctx),
    ...velocityRules(ctx),
    stepUpRule(ctx),
  ];
  const failed = rules.find((r) => r.status === "fail");
  const warned = rules.find((r) => r.status === "warn");
  const top = failed ?? warned;
  return {
    layer: "L2",
    name: "Mandate rules",
    status: failed ? "fail" : warned ? "warn" : "pass",
    code: top ? top.code : "L2.OK",
    reason: top ? top.reason : `All ${rules.length} mandate rules passed.`,
    evidence: { rules },
  };
}

function mandateActiveRule({ world, now }: CheckContext): RuleResult {
  const m = world.mandate;
  if (m.status !== "active") return fail("mandate-active", "L2.MANDATE_INACTIVE", `The mandate is ${m.status}.`);
  if (now < new Date(m.validFrom) || now > new Date(m.validUntil)) {
    return fail("mandate-active", "L2.MANDATE_EXPIRED", "The mandate is outside its validity period.");
  }
  return pass("mandate-active", "L2.MANDATE_ACTIVE", "Mandate is active and in its validity period.");
}
