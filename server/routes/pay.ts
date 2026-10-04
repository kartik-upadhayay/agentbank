// POST /api/pay — an agent asks the bank to make a payment.
// Body: { request: PaymentRequest, firewall?: "on" | "off" }
//   on  (default): run the firewall → settle → signed receipt
//   off ("Without AgentBank" demo): pay blindly → receipt marked UNPROTECTED

import { Hono } from "hono";
import { z } from "zod";
import { buildReceipt } from "../../src/core/crypto/chain.js";
import { evaluatePayment } from "../../src/core/engine/pipeline.js";
import { settle, settleUnprotected } from "../../src/core/engine/settle.js";
import { newId } from "../../src/core/ids.js";
import { sessionView } from "../../src/core/rails/view.js";
import { PaymentRequest, type Decision, type LedgerEntry } from "../../src/core/types.js";
import { bankKey, getStore } from "../deps.js";

const PayBody = z.object({
  request: PaymentRequest,
  firewall: z.enum(["on", "off"]).default("on"),
});

export const pay = new Hono();

pay.post("/", async (c) => {
  const parsed = PayBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "bad_request", message: "Invalid payment request.", issues: parsed.error.issues.slice(0, 5) }, 400);
  }
  const { request: req, firewall } = parsed.data;
  const store = getStore();
  const world = await store.getWorld(req.sessionId);
  if (!world) return c.json({ error: "session_not_found", message: "Session expired — press Reset." }, 410);

  const now = new Date();
  let decision: Decision | null = null;
  let entry: LedgerEntry | null;

  if (firewall === "off") {
    entry = settleUnprotected(world, req, now);
  } else {
    decision = await evaluatePayment(req, { world, now });
    entry = settle(world, req, decision, now);
  }
  await store.putWorld(world);

  const bank = bankKey();
  const receipt = await store.appendReceipt((head) =>
    buildReceipt(
      {
        id: newId("rcp"),
        sessionId: req.sessionId,
        decisionId: decision?.id ?? null,
        requestId: req.id,
        outcome: decision ? decision.outcome : "UNPROTECTED",
        amountPaise: req.amountPaise,
        payeeVpa: req.payee.vpa,
        agentId: req.agentId,
        mandateId: req.mandateId,
        checks: decision ? decision.checks.map(({ layer, status, code }) => ({ layer, status, code })) : [],
        ...(entry ? { utr: entry.utr } : {}),
        issuedAt: now.toISOString(),
      },
      head,
      bank,
    ),
  );

  return c.json({ decision, receipt, ledgerEntry: entry, session: sessionView(world) });
});
