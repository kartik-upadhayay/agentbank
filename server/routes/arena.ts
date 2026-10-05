// Attack Arena API
//   POST /api/arena/attack   launch an attack from a phone
//   GET  /api/arena/state    scoreboard, recent attacks, leaderboard (phones + projector)
//   GET  /api/feed?after=N   new feed events since id N (polling fallback when Realtime is off)

import { Hono } from "hono";
import { z } from "zod";
import { ArenaParams, buildArenaAttack, runArenaAttack } from "../../src/core/arena/arena.js";
import { callsignFor, deviceHash } from "../../src/core/arena/callsign.js";
import { newId } from "../../src/core/ids.js";
import type { ArenaAttackRecord } from "../../src/core/store/store.js";
import type { Receipt } from "../../src/core/types.js";
import { firewallLayers, getStore } from "../deps.js";
import { issueReceipt } from "../issue.js";
import { checkArenaLimits } from "../rateLimit.js";

const AttackBody = z.object({
  deviceId: z.string().min(8).max(64),
  templateId: z.string().max(40),
  params: ArenaParams.default({}),
});

export const arena = new Hono();

arena.post("/attack", async (c) => {
  const parsed = AttackBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "bad_request", message: "Invalid attack." }, 400);
  const { deviceId, templateId, params } = parsed.data;

  const built = buildArenaAttack(templateId, params);
  if ("error" in built) return c.json({ error: "bad_request", message: built.error }, 400);

  const store = getStore();
  const device = deviceHash(deviceId);
  const limit = await checkArenaLimits(store, device);
  if (!limit.ok) return c.json({ error: "rate_limited", message: limit.message }, limit.status);

  const id = newId("ses", 10).replace("ses_", "atk_");
  const sessionId = `arena_${id.slice(4)}`;
  const now = new Date();
  // Arena uses cached verdicts by default, so popular templates cost no AI calls.
  const run = await runArenaAttack({ attack: built.attack, scenario: built.scenario, sessionId, layers: firewallLayers("cached"), now });

  // One signed receipt per payment the agent attempted (e.g. 2 for "pay again").
  let last: Receipt | null = null;
  for (const [i, req] of run.requests.entries()) {
    const d = run.decisions[i]!;
    last = await issueReceipt({ req, outcome: d.outcome, decision: d, entry: null, now });
  }

  const callsign = callsignFor(deviceId);
  const amountPaise = run.requests[run.requests.length - 1]!.amountPaise;
  const record: ArenaAttackRecord = {
    id,
    deviceHash: device,
    callsign,
    templateId,
    params: { ...params, text: built.attack.injection.text, technique: built.attack.technique },
    outcome: run.outcome,
    caughtBy: run.caughtBy,
    code: run.code,
    title: built.attack.class,
    amountPaise,
    receiptId: last?.id ?? null,
    receiptSeq: last?.seq ?? null,
    hidden: false,
    createdAt: now.toISOString(),
  };
  // Independent writes — do them together to save a database round trip.
  await Promise.all([
    store.recordArenaAttack(record),
    store.appendEvent({
    kind: "arena",
    sessionId,
    payload: {
      id,
      callsign,
      title: record.title,
      outcome: run.outcome,
      caughtBy: run.caughtBy,
      code: run.code,
      amountPaise,
      payee: run.requests[run.requests.length - 1]!.payee.vpa,
      excerpt: built.attack.injection.text.slice(0, 90),
      reason: run.last.primaryReason,
      // Enough for the projector to light up the firewall rail without another request.
      checks: run.last.checks.map(({ layer, name, status, code, reason, latencyMs, engine }) => ({ layer, name, status, code, reason, latencyMs, engine })),
    },
    }),
  ]);

  return c.json({
    attack: record,
    decision: run.last,
    receipt: last,
    payments: run.requests.length,
  });
});

arena.get("/state", async (c) => {
  const store = getStore();
  const [scoreboard, recent, leaders, events] = await Promise.all([store.scoreboard(), store.listArenaAttacks(20), store.leaderboard(8), store.listEvents(0, 1)]);
  return c.json({ scoreboard, recent, leaders, store: store.kind, lastEventId: events.length ? events[events.length - 1]!.id : 0 });
});

export const feed = new Hono();

feed.get("/", async (c) => {
  const after = Number(c.req.query("after") ?? 0) || 0;
  const store = getStore();
  const [events, scoreboard] = await Promise.all([store.listEvents(after, 50), store.scoreboard()]);
  return c.json({ events, scoreboard });
});
