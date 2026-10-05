// The AgentBank API — one Hono app used in two places:
//   • locally by server/dev.ts (Node server on :8787)
//   • on Vercel by api/index.ts (one serverless function)

import { Hono } from "hono";
import { formatRupees } from "../src/core/money.js";
import { getBudget, getProviders, getStore } from "./deps.js";
import { env } from "./env.js";
import { pay } from "./routes/pay.js";
import { receipts } from "./routes/receipts.js";
import { session } from "./routes/session.js";
import { stepup } from "./routes/stepup.js";
import { arena, feed } from "./routes/arena.js";
import { registry } from "./routes/registry.js";

export const app = new Hono().basePath("/api");

app.route("/session", session);
app.route("/pay", pay);
app.route("/stepup", stepup);
app.route("/receipts", receipts);
app.route("/arena", arena);
app.route("/feed", feed);
app.route("/registry", registry);

// GET /api/health          — configuration at a glance
// GET /api/health?probe=1  — also sends one tiny request to each AI provider (uses quota)
app.get("/health", async (c) => {
  const e = env();
  const providers = getProviders();
  const probe = c.req.query("probe") === "1";
  const llm = await Promise.all(
    providers.map(async (p) => {
      const info: Record<string, unknown> = { provider: p.name, models: p.models };
      if (probe) {
        const t0 = Date.now();
        try {
          const r = await p.complete({
            system: "Reply with JSON only.",
            user: 'Reply with {"ok": true}',
            schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] },
            timeoutMs: p.name === "ollama" ? e.OLLAMA_TIMEOUT_MS : e.CLOUD_TIMEOUT_MS,
          });
          Object.assign(info, { ok: true, model: r.model, ms: Date.now() - t0 });
        } catch (err) {
          Object.assign(info, { ok: false, error: (err as Error).message.slice(0, 160), ms: Date.now() - t0 });
        }
      }
      return info;
    }),
  );
  return c.json({
    ok: true,
    service: "agentbank",
    time: new Date().toISOString(),
    runtime: e.VERCEL ? "vercel" : "local",
    store: getStore().kind,
    bankKey: e.BANK_SIGNING_KEY ? e.BANK_KEY_ID : "missing",
    llm,
    llmBudget: getBudget().usage(),
    coreCheck: formatRupees(150000), // proves shared src/core code runs on the server
  });
});

app.notFound((c) => c.json({ error: "not_found", path: c.req.path }, 404));

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "internal", message: err.message }, 500);
});
