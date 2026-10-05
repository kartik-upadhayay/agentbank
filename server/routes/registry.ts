// Simulated UAP registry admin.
//   POST /api/registry/status  { sessionId, status: active | suspended | revoked }
// Revoking the agent makes its very next payment fail L1 — and it stays revoked across
// console runs until reactivated.

import { Hono } from "hono";
import { z } from "zod";
import { sessionView } from "../../src/core/rails/view.js";
import { setAgentStatus } from "../../src/core/rails/uap-registry.js";
import { getStore } from "../deps.js";

const Body = z.object({ sessionId: z.string(), status: z.enum(["active", "suspended", "revoked"]) });

export const registry = new Hono();

registry.post("/status", async (c) => {
  const parsed = Body.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "bad_request", message: "sessionId and status are required." }, 400);
  const store = getStore();
  const world = await store.getWorld(parsed.data.sessionId);
  if (!world) return c.json({ error: "session_not_found", message: "Session expired — press Reset." }, 410);
  setAgentStatus(world, world.mandate.agentId, parsed.data.status);
  world.version++;
  await store.putWorld(world);
  return c.json({ session: sessionView(world) });
});
