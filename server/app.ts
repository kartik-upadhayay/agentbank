// The AgentBank API — one Hono app used in two places:
//   • locally by server/dev.ts (Node server on :8787)
//   • on Vercel by api/index.ts (one serverless function)

import { Hono } from "hono";
import { formatRupees } from "../src/core/money.js";
import { env } from "./env.js";
import { pay } from "./routes/pay.js";
import { receipts } from "./routes/receipts.js";
import { session } from "./routes/session.js";

export const app = new Hono().basePath("/api");

app.route("/session", session);
app.route("/pay", pay);
app.route("/receipts", receipts);

app.get("/health", (c) => {
  const e = env();
  return c.json({
    ok: true,
    service: "agentbank",
    time: new Date().toISOString(),
    runtime: e.VERCEL ? "vercel" : "local",
    store: e.STORE,
    bankKey: e.BANK_SIGNING_KEY ? e.BANK_KEY_ID : "missing",
    llmChain: e.LLM_CHAIN.split(","),
    coreCheck: formatRupees(150000), // proves shared src/core code runs on the server
  });
});

app.notFound((c) => c.json({ error: "not_found", path: c.req.path }, 404));

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "internal", message: err.message }, 500);
});
