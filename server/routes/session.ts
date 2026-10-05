// POST /api/session            create a demo session: a fresh world + register the agent's public key
//                              optional { mandate } = a mandate the user built in the wizard
// GET  /api/session/:id        current state
// POST /api/session/:id/reset  fresh world, same agent (used before each console run)
//                              optional { presetId }: a demo goal, or "custom" to keep the user's own mandate

import { Hono } from "hono";
import { z } from "zod";
import { newId } from "../../src/core/ids.js";
import { sessionView } from "../../src/core/rails/view.js";
import { seedWorld } from "../../src/core/rails/world.js";
import { customPreset, MANDATE_PRESETS } from "../../src/core/scenarios/presets.js";
import { getStore } from "../deps.js";

const CustomMandate = z
  .object({
    goal: z.string().trim().min(5).max(160),
    budgetPaise: z.number().int().min(10_000).max(1_000_000),
    perTxnPaise: z.number().int().min(1_000).max(1_000_000),
    stepUpAbovePaise: z.number().int().min(0).max(1_000_000),
    maxTxnsPerHour: z.number().int().min(1).max(20),
    allow: z.array(z.enum(["groceries", "household", "pharmacy"])).min(1),
    merchants: z.array(z.enum(["freshkart", "mediplus", "desimart"])).min(1),
    validDays: z.number().int().min(1).max(90),
  })
  .strict();

const CreateBody = z.object({
  agentPublicKey: z.string().min(40).max(64),
  presetId: z.string().optional(),
  mandate: CustomMandate.optional(),
});

export const session = new Hono();

session.post("/", async (c) => {
  const parsed = CreateBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "bad_request", message: parsed.error.issues[0]?.message ?? "agentPublicKey (base64 Ed25519) is required." }, 400);
  const presetId = parsed.data.presetId ?? "weekly-groceries";
  if (!parsed.data.mandate && !MANDATE_PRESETS[presetId]) return c.json({ error: "bad_request", message: `Unknown preset ${presetId}` }, 400);

  const world = seedWorld({
    sessionId: newId("ses"),
    agentId: newId("agt"),
    agentPublicKey: parsed.data.agentPublicKey,
    presetId,
    customPreset: parsed.data.mandate ? customPreset(parsed.data.mandate) : undefined,
    now: new Date(),
  });
  await getStore().putWorld(world);
  return c.json({ session: sessionView(world) });
});

session.get("/:id", async (c) => {
  const world = await getStore().getWorld(c.req.param("id"));
  if (!world) return c.json({ error: "session_not_found" }, 404);
  return c.json({ session: sessionView(world) });
});

session.post("/:id/reset", async (c) => {
  const store = getStore();
  const old = await store.getWorld(c.req.param("id"));
  if (!old) return c.json({ error: "session_not_found" }, 404);
  const agent = old.registry[old.mandate.agentId];
  if (!agent) return c.json({ error: "session_corrupt" }, 500);
  // { presetId } switches the user's goal (e.g. weekly groceries ↔ party for 20);
  // "custom" (or nothing) keeps the mandate the user built in the wizard.
  const body = (await c.req.json().catch(() => ({}))) as { presetId?: string };
  const keepCustom = !!old.customPreset && (!body.presetId || body.presetId === "custom");
  const presetId = body.presetId && MANDATE_PRESETS[body.presetId] ? body.presetId : old.presetId;
  const world = seedWorld({
    sessionId: old.sessionId,
    agentId: agent.agentId,
    agentPublicKey: agent.publicKey,
    presetId: MANDATE_PRESETS[presetId] ? presetId : "weekly-groceries",
    customPreset: keepCustom ? old.customPreset : undefined,
    now: new Date(),
  });
  // A revoked or suspended agent stays that way across runs until it is reactivated.
  const fresh = world.registry[agent.agentId];
  if (fresh) fresh.status = agent.status;
  await store.putWorld(world);
  return c.json({ session: sessionView(world) });
});
