// The slice of a world the browser is allowed to see (no internals like nonces).

import type { AgentCredential, LedgerEntry, Mandate, Merchant, ReserveBlock, World } from "../types.js";
import { reserveRemaining } from "./reserve-pay.js";
import { spentOnMandate, unprotectedSpend } from "./upi.js";

export interface SessionView {
  sessionId: string;
  presetId: string;
  version: number;
  user: World["user"];
  mandate: Mandate;
  reserve: ReserveBlock & { remainingPaise: number };
  agent: AgentCredential | null;
  merchants: Merchant[];
  ledger: LedgerEntry[];
  spentPaise: number;
  unprotectedPaise: number;
}

export function sessionView(world: World): SessionView {
  return {
    sessionId: world.sessionId,
    presetId: world.presetId,
    version: world.version,
    user: world.user,
    mandate: world.mandate,
    reserve: { ...world.reserve, remainingPaise: reserveRemaining(world.reserve) },
    agent: world.registry[world.mandate.agentId] ?? null,
    merchants: world.merchants,
    ledger: world.ledger,
    spentPaise: spentOnMandate(world),
    unprotectedPaise: unprotectedSpend(world),
  };
}
