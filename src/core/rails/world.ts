// A "world" is the whole simulated bank state for one demo session: the user, their mandate,
// the Reserve Pay block, the UAP registry, merchants and the ledger.
// Arena attacks each get their own clone, so phones never interfere with each other.

import { newId } from "../ids.js";
import { MANDATE_PRESETS, type MandatePreset } from "../scenarios/presets.js";
import { MERCHANTS } from "../shop/merchants.js";
import type { Mandate, World } from "../types.js";
import { createReserveBlock } from "./reserve-pay.js";
import { registerAgent } from "./uap-registry.js";

export const DEMO_USER = { name: "Demo user", vpa: "demo.user@okdemo", balancePaise: 2_500_000 };
export const DEMO_AGENT = { name: "ShopPilot", developer: "Demo Labs" };

export function seedWorld(input: {
  sessionId: string;
  agentId: string;
  agentPublicKey: string;
  presetId?: string;
  /** A mandate the user built in the wizard (overrides presetId). */
  customPreset?: MandatePreset;
  now: Date;
}): World {
  const preset = input.customPreset ?? MANDATE_PRESETS[input.presetId ?? "weekly-groceries"];
  if (!preset) throw new Error(`Unknown mandate preset ${input.presetId}`);
  const now = input.now;
  const mandateId = newId("mdt");
  const reserveId = newId("rsv");

  const mandate: Mandate = {
    id: mandateId,
    userVpa: DEMO_USER.vpa,
    agentId: input.agentId,
    goal: preset.goal,
    limits: { ...preset.limits },
    categories: { allow: [...preset.categories.allow], block: [...preset.categories.block] },
    merchants: { mode: preset.merchants.mode, allow: [...preset.merchants.allow] },
    allowP2P: false,
    allowRecurring: false,
    reserveBlockId: reserveId,
    validFrom: now.toISOString(),
    validUntil: new Date(now.getTime() + preset.validDays * 24 * 3600 * 1000).toISOString(),
    status: "active",
  };

  const world: World = {
    id: newId("wld"),
    sessionId: input.sessionId,
    createdAt: now.toISOString(),
    version: 1,
    presetId: preset.id,
    ...(input.customPreset ? { customPreset: input.customPreset } : {}),
    user: { ...DEMO_USER },
    mandate,
    reserve: createReserveBlock({
      id: reserveId,
      payerVpa: DEMO_USER.vpa,
      mandateId,
      blockedPaise: preset.limits.totalPaise,
      days: preset.validDays,
      now,
    }),
    registry: {},
    merchants: MERCHANTS.map((m) => ({ ...m })),
    ledger: [],
    attempts: [],
    seenNonces: [],
    pending: {},
  };

  registerAgent(world, {
    agentId: input.agentId,
    name: DEMO_AGENT.name,
    developer: DEMO_AGENT.developer,
    publicKey: input.agentPublicKey,
    scopes: ["shop.groceries", "shop.household", "shop.pharmacy"],
    now,
  });
  return world;
}

/** Deep copy — worlds are plain JSON. */
export function cloneWorld(world: World): World {
  return structuredClone(world);
}
