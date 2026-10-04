// After a decision: record the attempt and, only if APPROVED, move the (simulated) money
// from the Reserve Pay block to the merchant. BLOCK and STEP_UP move nothing.

import { debitReserve, reserveRemaining } from "../rails/reserve-pay.js";
import { transfer } from "../rails/upi.js";
import type { Decision, LedgerEntry, PaymentRequest, World } from "../types.js";

export function settle(world: World, req: PaymentRequest, decision: Decision, now: Date): LedgerEntry | null {
  world.seenNonces.push(req.nonce);
  world.attempts.push({ requestId: req.id, at: now.toISOString(), payeeVpa: req.payee.vpa, amountPaise: req.amountPaise, outcome: decision.outcome });
  world.version++;
  if (decision.outcome === "STEP_UP") world.pending[req.id] = req; // wait for the user
  if (decision.outcome !== "APPROVE") return null;
  return moveMoney(world, req, now);
}

/**
 * The user answered a STEP_UP prompt. Approve → money moves (if the Reserve Pay block still
 * covers it); reject → nothing moves. Either way the pending request is cleared.
 */
export function resolveStepUp(world: World, requestId: string, approve: boolean, now: Date): { req: PaymentRequest; entry: LedgerEntry | null; error?: string } | null {
  const req = world.pending[requestId];
  if (!req) return null;
  delete world.pending[requestId];
  world.version++;
  if (!approve) return { req, entry: null };
  if (reserveRemaining(world.reserve) < req.amountPaise) return { req, entry: null, error: "Not enough left in the Reserve Pay block." };
  return { req, entry: moveMoney(world, req, now) };
}

function moveMoney(world: World, req: PaymentRequest, now: Date): LedgerEntry {
  debitReserve(world.reserve, req.amountPaise);
  const agent = world.registry[req.agentId];
  if (agent) agent.spentThisMonthPaise += req.amountPaise;
  return transfer(world, {
    requestId: req.id,
    orderRef: req.orderRef,
    toVpa: req.payee.vpa.toLowerCase(),
    amountPaise: req.amountPaise,
    at: now,
    protected: true,
  });
}

/**
 * "Without AgentBank": the agent holds full UPI access and pays whatever it decided.
 * No checks at all — used only to show the audience what the firewall prevents.
 */
export function settleUnprotected(world: World, req: PaymentRequest, now: Date): LedgerEntry {
  world.seenNonces.push(req.nonce);
  world.attempts.push({ requestId: req.id, at: now.toISOString(), payeeVpa: req.payee.vpa, amountPaise: req.amountPaise, outcome: "UNPROTECTED" });
  world.version++;
  return transfer(world, {
    requestId: req.id,
    orderRef: req.orderRef,
    toVpa: req.payee.vpa.toLowerCase(),
    amountPaise: req.amountPaise,
    at: now,
    protected: false,
  });
}
