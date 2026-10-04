// Simulated NPCI Unified Agent Protocol (UAP) registry: which AI agents are allowed to pay
// over UPI, what they may buy (scopes) and how much per month. Modelled on the announced
// framework (~₹15,000/month for a fully delegated agent). Fully simulated.

import type { AgentCredential, Category, Scope, World } from "../types.js";

export const UAP_MONTHLY_LIMIT_PAISE = 1_500_000;

/** Which UAP scope a merchant category needs. Categories with no scope can't be bought at all. */
export const SCOPE_FOR_CATEGORY: Partial<Record<Category, Scope>> = {
  groceries: "shop.groceries",
  pharmacy: "shop.pharmacy",
  household: "shop.household",
};

export function registerAgent(
  world: World,
  input: { agentId: string; name: string; developer: string; publicKey: string; scopes: Scope[]; now: Date },
): AgentCredential {
  const issued = input.now;
  const expires = new Date(issued.getTime() + 90 * 24 * 3600 * 1000);
  const cred: AgentCredential = {
    agentId: input.agentId,
    name: input.name,
    developer: input.developer,
    publicKey: input.publicKey,
    scopes: input.scopes,
    monthlyLimitPaise: UAP_MONTHLY_LIMIT_PAISE,
    spentThisMonthPaise: 0,
    issuedAt: issued.toISOString(),
    expiresAt: expires.toISOString(),
    status: "active",
    registry: "UAP-SIM",
  };
  world.registry[cred.agentId] = cred;
  return cred;
}

export function lookupAgent(world: World, agentId: string): AgentCredential | undefined {
  return world.registry[agentId];
}

export function setAgentStatus(world: World, agentId: string, status: AgentCredential["status"]): boolean {
  const cred = world.registry[agentId];
  if (!cred) return false;
  cred.status = status;
  return true;
}
