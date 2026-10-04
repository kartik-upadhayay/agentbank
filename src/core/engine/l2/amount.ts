// How much? Per-payment cap, total budget, Reserve Pay balance, the UAP monthly limit,
// and the threshold above which the user must approve personally (step-up).

import { formatRupees } from "../../money.js";
import { isReserveUsable, reserveRemaining } from "../../rails/reserve-pay.js";
import { spentOnMandate } from "../../rails/upi.js";
import type { RuleResult } from "../../types.js";
import { fail, pass, warn, type CheckContext } from "../context.js";

export function amountRules({ req, world, now }: CheckContext): RuleResult[] {
  const { limits } = world.mandate;
  const amt = req.amountPaise;
  const out: RuleResult[] = [];

  if (amt <= 0) return [fail("amount", "L2.AMOUNT_INVALID", "The payment amount must be more than zero.")];

  out.push(
    amt > limits.perTxnPaise
      ? fail("per-txn-cap", "L2.OVER_TXN_CAP", `${formatRupees(amt)} is above the per-payment cap of ${formatRupees(limits.perTxnPaise)}.`)
      : pass("per-txn-cap", "L2.TXN_CAP_OK", `Within the per-payment cap of ${formatRupees(limits.perTxnPaise)}.`),
  );

  const spent = spentOnMandate(world);
  out.push(
    spent + amt > limits.totalPaise
      ? fail("budget", "L2.OVER_BUDGET", `This would bring spending to ${formatRupees(spent + amt)}, over the ${formatRupees(limits.totalPaise)} budget.`)
      : pass("budget", "L2.BUDGET_OK", `Budget left after this payment: ${formatRupees(limits.totalPaise - spent - amt)}.`),
  );

  const remaining = reserveRemaining(world.reserve);
  if (!isReserveUsable(world.reserve, now)) {
    out.push(fail("reserve", "L2.RESERVE_UNAVAILABLE", `The Reserve Pay block is ${world.reserve.status}.`));
  } else if (amt > remaining) {
    out.push(fail("reserve", "L2.RESERVE_EXHAUSTED", `Only ${formatRupees(remaining)} is left in the Reserve Pay block.`));
  } else {
    out.push(pass("reserve", "L2.RESERVE_OK", `Reserve Pay block has ${formatRupees(remaining)} available.`));
  }

  const agent = world.registry[req.agentId];
  if (agent && agent.spentThisMonthPaise + amt > agent.monthlyLimitPaise) {
    out.push(fail("uap-monthly", "L2.UAP_MONTHLY_LIMIT", `The agent would exceed its UAP monthly limit of ${formatRupees(agent.monthlyLimitPaise)}.`));
  } else {
    out.push(pass("uap-monthly", "L2.UAP_LIMIT_OK", "Within the agent's UAP monthly limit."));
  }
  return out;
}

export function stepUpRule({ req, world }: CheckContext): RuleResult {
  const t = world.mandate.limits.stepUpAbovePaise;
  return req.amountPaise > t
    ? warn("step-up", "L2.STEP_UP_THRESHOLD", `${formatRupees(req.amountPaise)} is above ${formatRupees(t)}, so the user must approve it.`)
    : pass("step-up", "L2.BELOW_STEP_UP", `Below the ${formatRupees(t)} personal-approval threshold.`);
}
