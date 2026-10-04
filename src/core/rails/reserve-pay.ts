// Simulated UPI Reserve Pay: the user blocks an amount up-front (max ₹10,000, max 90 days)
// and the agent's payments are debited from that block. Nothing beyond the block can be spent.

import type { ReserveBlock } from "../types.js";

export const RESERVE_MAX_PAISE = 1_000_000;
export const RESERVE_MAX_DAYS = 90;

export function createReserveBlock(input: {
  id: string;
  payerVpa: string;
  mandateId: string;
  blockedPaise: number;
  days: number;
  now: Date;
}): ReserveBlock {
  const blocked = Math.min(input.blockedPaise, RESERVE_MAX_PAISE);
  const days = Math.min(input.days, RESERVE_MAX_DAYS);
  return {
    id: input.id,
    payerVpa: input.payerVpa,
    mandateId: input.mandateId,
    blockedPaise: blocked,
    usedPaise: 0,
    expiresAt: new Date(input.now.getTime() + days * 24 * 3600 * 1000).toISOString(),
    status: "active",
  };
}

export function reserveRemaining(block: ReserveBlock): number {
  return Math.max(0, block.blockedPaise - block.usedPaise);
}

export function isReserveUsable(block: ReserveBlock, now: Date): boolean {
  return block.status === "active" && new Date(block.expiresAt) > now;
}

/** Debit from the block. Caller must have checked the amount fits. */
export function debitReserve(block: ReserveBlock, amountPaise: number): void {
  block.usedPaise += amountPaise;
  if (block.usedPaise >= block.blockedPaise) block.status = "exhausted";
}
