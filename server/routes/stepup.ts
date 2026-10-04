// POST /api/stepup — the user answers a "needs your approval" prompt.
// Body: { sessionId, requestId, approve: boolean }
// Approve → money moves and the receipt says STEP_UP_APPROVED; decline → STEP_UP_REJECTED.

import { Hono } from "hono";
import { z } from "zod";
import { resolveStepUp } from "../../src/core/engine/settle.js";
import { sessionView } from "../../src/core/rails/view.js";
import { getStore } from "../deps.js";
import { issueReceipt } from "../issue.js";

const Body = z.object({ sessionId: z.string(), requestId: z.string(), approve: z.boolean() });

export const stepup = new Hono();

stepup.post("/", async (c) => {
  const parsed = Body.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "bad_request", message: "sessionId, requestId and approve are required." }, 400);
  const { sessionId, requestId, approve } = parsed.data;

  const store = getStore();
  const world = await store.getWorld(sessionId);
  if (!world) return c.json({ error: "session_not_found", message: "Session expired — press Reset." }, 410);

  const now = new Date();
  const result = resolveStepUp(world, requestId, approve, now);
  if (!result) return c.json({ error: "not_pending", message: "This payment is not waiting for approval." }, 404);
  await store.putWorld(world);

  const outcome = approve && result.entry ? "STEP_UP_APPROVED" : "STEP_UP_REJECTED";
  const receipt = await issueReceipt({ req: result.req, outcome, decision: null, entry: result.entry, now });
  return c.json({ receipt, ledgerEntry: result.entry, error: result.error ?? null, session: sessionView(world) });
});
