// Turns the four layer results into one decision: APPROVE, BLOCK or STEP_UP (ask the user).
//   1. L1 fails            → BLOCK (unknown or revoked agent gets nothing evaluated)
//   2. L2 or L3 fails      → BLOCK
//   3. L4 (the LLM) can only say no: it can turn pass into STEP_UP/BLOCK, never undo a rule block
//   4. L4 error / timeout  → STEP_UP "intent unverifiable" (fail closed)
//   5. any warning         → STEP_UP;   everything passes → APPROVE

import type { CheckResult, Outcome } from "../types.js";

export interface Combined {
  outcome: Outcome;
  primary: Pick<CheckResult, "code" | "reason" | "layer"> ;
}

export function combine(checks: CheckResult[]): Combined {
  const order = ["L1", "L2", "L3", "L4"];
  const sorted = [...checks].sort((a, b) => order.indexOf(a.layer) - order.indexOf(b.layer));

  const failed = sorted.find((c) => c.status === "fail");
  if (failed) return { outcome: "BLOCK", primary: failed };

  const errored = sorted.find((c) => c.status === "error");
  if (errored) {
    return {
      outcome: "STEP_UP",
      primary: { layer: errored.layer, code: errored.code, reason: `Intent could not be verified, so the user decides. ${errored.reason}` },
    };
  }

  const warned = sorted.find((c) => c.status === "warn");
  if (warned) return { outcome: "STEP_UP", primary: warned };

  return { outcome: "APPROVE", primary: { layer: "L4", code: "OK", reason: "Every check passed." } };
}
