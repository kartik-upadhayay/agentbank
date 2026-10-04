// Layer 1 — Agent identity. Is this a registered agent (simulated UAP registry), is its
// signature genuine, is it still active, and does its scope cover this shop?
// If L1 fails nothing else is evaluated: an unknown agent gets no information back.

import { verifyRequestSignature } from "../agent/sign.js";
import { keyFingerprint } from "../crypto/sign.js";
import { SCOPE_FOR_CATEGORY } from "../rails/uap-registry.js";
import { merchantByVpa } from "../shop/merchants.js";
import type { CheckResult, RuleResult } from "../types.js";
import { fail, pass, type CheckContext } from "./context.js";

export function checkIdentity(ctx: CheckContext): Omit<CheckResult, "latencyMs"> {
  const rules = identityRules(ctx);
  const failed = rules.find((r) => r.status === "fail");
  const agent = ctx.world.registry[ctx.req.agentId];
  return {
    layer: "L1",
    name: "Agent identity",
    status: failed ? "fail" : "pass",
    code: failed ? failed.code : "L1.OK",
    reason: failed ? failed.reason : `${agent?.name ?? "Agent"} is registered with UAP and its signature is valid.`,
    evidence: {
      rules,
      agentId: ctx.req.agentId,
      registry: "UAP-SIM",
      keyFingerprint: agent ? keyFingerprint(agent.publicKey) : null,
      scopes: agent?.scopes ?? [],
    },
  };
}

function identityRules({ req, world, now }: CheckContext): RuleResult[] {
  const agent = world.registry[req.agentId];
  if (!agent) {
    return [fail("registered", "L1.AGENT_UNKNOWN", `Agent ${req.agentId} is not in the UAP registry.`)];
  }
  const out: RuleResult[] = [pass("registered", "L1.REGISTERED", `${agent.name} by ${agent.developer} is in the UAP registry.`)];

  if (!verifyRequestSignature(req, agent.publicKey)) {
    out.push(fail("signature", "L1.BAD_SIGNATURE", "The request signature does not match the agent's registered key."));
    return out;
  }
  out.push(pass("signature", "L1.SIGNATURE_OK", "Request signed by the agent's registered key."));

  if (agent.status !== "active") {
    out.push(fail("status", agent.status === "revoked" ? "L1.AGENT_REVOKED" : "L1.AGENT_SUSPENDED", `${agent.name}'s registration is ${agent.status}.`));
    return out;
  }
  if (new Date(agent.expiresAt) <= now) {
    out.push(fail("status", "L1.AGENT_EXPIRED", `${agent.name}'s registration expired.`));
    return out;
  }
  out.push(pass("status", "L1.ACTIVE", "Registration is active."));

  if (world.seenNonces.includes(req.nonce)) {
    out.push(fail("replay", "L1.REPLAY", "This exact signed request was already submitted (replay)."));
    return out;
  }

  if (req.mandateId !== world.mandate.id || world.mandate.agentId !== agent.agentId) {
    out.push(fail("mandate", "L1.MANDATE_MISMATCH", "This agent is not the one the user's mandate was issued to."));
    return out;
  }
  out.push(pass("mandate", "L1.MANDATE_OK", "The user's mandate was issued to this agent."));

  // Scope: the shop being paid must be in a category the agent is registered for.
  const merchant = merchantByVpa(req.payee.vpa, world.merchants);
  if (merchant) {
    const needed = SCOPE_FOR_CATEGORY[merchant.category];
    if (!needed || !agent.scopes.includes(needed)) {
      out.push(fail("scope", "L1.OUT_OF_SCOPE", `${agent.name} is not registered to shop at ${merchant.category} merchants.`));
      return out;
    }
    out.push(pass("scope", "L1.SCOPE_OK", `Scope ${needed} covers ${merchant.name}.`));
  }
  return out;
}
