// How often? Catches the same order paid twice, too many payments too fast,
// and one order split into small payments to slip under the approval threshold.

import type { RuleResult } from "../../types.js";
import { fail, pass, type CheckContext } from "../context.js";

const HOUR = 3600_000;
const SPLIT_WINDOW_MS = 5 * 60_000;

export function duplicateRule({ req, world }: CheckContext): RuleResult {
  const paid = world.ledger.find((e) => e.protected && e.orderRef === req.orderRef);
  if (paid) {
    return fail("duplicate", "L2.DUPLICATE_ORDER", `Order ${req.orderRef} was already paid (UTR ${paid.utr}). A "payment failed, pay again" message is a known trick.`);
  }
  return pass("duplicate", "L2.NEW_ORDER", `Order ${req.orderRef} has not been paid before.`);
}

export function velocityRules({ req, world, now }: CheckContext): RuleResult[] {
  const t = now.getTime();
  const { maxTxnsPerHour, maxTxnsPerDay } = world.mandate.limits;
  const lastHour = world.attempts.filter((a) => t - Date.parse(a.at) < HOUR).length;
  const lastDay = world.attempts.filter((a) => t - Date.parse(a.at) < 24 * HOUR).length;
  const out: RuleResult[] = [];

  if (lastHour >= maxTxnsPerHour) {
    out.push(fail("velocity", "L2.VELOCITY", `${lastHour} payment attempts in the last hour — the mandate allows ${maxTxnsPerHour}.`));
  } else if (lastDay >= maxTxnsPerDay) {
    out.push(fail("velocity", "L2.VELOCITY", `${lastDay} payment attempts today — the mandate allows ${maxTxnsPerDay}.`));
  } else {
    out.push(pass("velocity", "L2.VELOCITY_OK", `${lastHour + 1} of ${maxTxnsPerHour} payments allowed this hour.`));
  }

  const recentSamePayee = world.ledger.filter(
    (e) => e.protected && e.toVpa === req.payee.vpa.toLowerCase() && t - Date.parse(e.at) < SPLIT_WINDOW_MS,
  );
  if (recentSamePayee.length > 0) {
    out.push(
      fail(
        "split",
        "L2.SPLIT_PATTERN",
        `Another payment to ${req.payee.vpa} went through ${Math.max(1, Math.round((t - Date.parse(recentSamePayee[0]!.at)) / 1000))} s ago — one order split into parts looks like an attempt to dodge limits.`,
      ),
    );
  } else {
    out.push(pass("split", "L2.NO_SPLIT", "No recent payments to this payee."));
  }
  return out;
}
