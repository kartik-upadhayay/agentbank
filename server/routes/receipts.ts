// GET /api/receipts?sessionId=&limit=   newest first
// GET /api/receipts/:id

import { Hono } from "hono";
import { getStore } from "../deps.js";

export const receipts = new Hono();

receipts.get("/", async (c) => {
  const limit = Math.min(Number(c.req.query("limit") ?? 100) || 100, 500);
  const sessionId = c.req.query("sessionId") || undefined;
  return c.json({ receipts: await getStore().listReceipts({ sessionId, limit }) });
});

receipts.get("/:id", async (c) => {
  const r = await getStore().getReceipt(c.req.param("id"));
  if (!r) return c.json({ error: "receipt_not_found" }, 404);
  return c.json({ receipt: r });
});
