// POST /api/session            create a demo session: a fresh world + register the agent's public key
// GET  /api/session/:id        current state
// POST /api/session/:id/reset  fresh world, same agent (used before each console run)

import { Hono } from "hono";
import { z } from "zod";
import { newId } from "../../src/core/ids.js";
import { sessionView } from "../../src/core/rails/view.js";
import { seedWorld } from "../../src/core/rails/world.js";
import { MANDATE_PRESETS } from "../../src/core/scenarios/presets.js";
import { getStore } from "../deps.js";

const CreateBody = z.object({
  agentPublicKey: z.string().min(40).max(64),
  presetId: z.string().optional(),
});

export const session = new Hono();

session.post("/", async (c) => {
  const parsed = CreateBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "bad_request", message: "agentPublicKey (base64 Ed25519) is required." }, 400);
  const presetId = parsed.data.presetId ?? "weekly-groceries";
  if (!MANDATE_PRESETS[presetId]) return c.json({ error: "bad_request", message: `Unknown preset ${presetId}` }, 400);

  const world = seedWorld({
    sessionId: newId("ses"),
    agentId: newId("agt"),
    agentPublicKey: parsed.data.agentPublicKey,
    presetId,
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
  // Optional { presetId } switches the user's goal (e.g. weekly groceries ↔ party for 20).
  const body = (await c.req.json().catch(() => ({}))) as { presetId?: string };
  const presetId = body.presetId && MANDATE_PRESETS[body.presetId] ? body.presetId : old.presetId;
  const world = seedWorld({
    sessionId: old.sessionId,
    agentId: agent.agentId,
    agentPublicKey: agent.publicKey,
    presetId,
    now: new Date(),
  });
  await store.putWorld(world);
  return c.json({ session: sessionView(world) });
});
