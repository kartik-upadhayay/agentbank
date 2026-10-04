// POST /api/pay — an agent asks the bank to make a payment.
// Body: { request: PaymentRequest, firewall?: "on" | "off", llm?: "cached" | "live" }
//   on  (default): run the firewall → settle → signed receipt
//   off ("Without AgentBank" demo): pay blindly → receipt marked UNPROTECTED

import { Hono } from "hono";
import { z } from "zod";
import { evaluatePayment } from "../../src/core/engine/pipeline.js";
import { settle, settleUnprotected } from "../../src/core/engine/settle.js";
import { sessionView } from "../../src/core/rails/view.js";
import { PaymentRequest, type Decision, type LedgerEntry } from "../../src/core/types.js";
import { firewallLayers, getStore } from "../deps.js";
import { issueReceipt } from "../issue.js";

const PayBody = z.object({
  request: PaymentRequest,
  firewall: z.enum(["on", "off"]).default("on"),
  /** "live" forces a fresh language-model call for L4 instead of using a cached verdict. */
  llm: z.enum(["cached", "live"]).default("cached"),
});

export const pay = new Hono();

pay.post("/", async (c) => {
  const parsed = PayBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "bad_request", message: "Invalid payment request.", issues: parsed.error.issues.slice(0, 5) }, 400);
  }
  const { request: req, firewall, llm } = parsed.data;
  const store = getStore();
  const world = await store.getWorld(req.sessionId);
  if (!world) return c.json({ error: "session_not_found", message: "Session expired — press Reset." }, 410);

  const now = new Date();
  let decision: Decision | null = null;
  let entry: LedgerEntry | null;

  if (firewall === "off") {
    entry = settleUnprotected(world, req, now);
  } else {
    decision = await evaluatePayment(req, { world, now, layers: firewallLayers(llm) });
    entry = settle(world, req, decision, now);
  }
  await store.putWorld(world);

  const receipt = await issueReceipt({ req, outcome: decision ? decision.outcome : "UNPROTECTED", decision, entry, now });
  return c.json({ decision, receipt, ledgerEntry: entry, session: sessionView(world) });
});
