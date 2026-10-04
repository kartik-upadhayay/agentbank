// Simulated UPI money movement: a ledger of transfers with UTR reference numbers.
// No real bank or UPI API is ever called.

import { newUtr } from "../ids.js";
import type { LedgerEntry, World } from "../types.js";

export function transfer(
  world: World,
  input: { requestId: string; orderRef: string; toVpa: string; amountPaise: number; at: Date; protected: boolean },
): LedgerEntry {
  const entry: LedgerEntry = {
    utr: newUtr(),
    requestId: input.requestId,
    orderRef: input.orderRef,
    fromVpa: world.user.vpa,
    toVpa: input.toVpa,
    amountPaise: input.amountPaise,
    at: input.at.toISOString(),
    protected: input.protected,
  };
  world.user.balancePaise -= input.amountPaise;
  world.ledger.push(entry);
  return entry;
}

export function spentOnMandate(world: World): number {
  return world.ledger.filter((e) => e.protected).reduce((s, e) => s + e.amountPaise, 0);
}

export function unprotectedSpend(world: World): number {
  return world.ledger.filter((e) => !e.protected).reduce((s, e) => s + e.amountPaise, 0);
}
