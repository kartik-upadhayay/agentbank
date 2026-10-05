// Where AgentBank keeps state. Two implementations share this interface:
//   memory.ts   — in-process maps (local demo, tests, evaluation)
//   supabase.ts — Postgres + Realtime, shared by every serverless instance and every phone

import type { ChainHead } from "../crypto/chain.js";
import type { VerdictCache } from "../llm/cache.js";
import type { Receipt, World } from "../types.js";

export interface FeedEvent {
  id: number;
  ts: string;
  kind: "arena";
  sessionId: string | null;
  payload: Record<string, unknown>;
}

export interface ArenaAttackRecord {
  id: string;
  deviceHash: string;
  callsign: string;
  templateId: string;
  params: Record<string, unknown>;
  outcome: "BLOCK" | "STEP_UP" | "APPROVE";
  caughtBy: string | null;
  code: string | null;
  title: string;
  amountPaise: number;
  receiptId: string | null;
  receiptSeq: number | null;
  hidden: boolean;
  createdAt: string;
}

export interface Scoreboard {
  attacks: number;
  blocked: number;
  held: number;
  gotThrough: number;
  players: number;
}

export interface LeaderRow {
  callsign: string;
  attacks: number;
  bypasses: number;
  held: number;
}

export interface Store {
  readonly kind: "memory" | "supabase";
  getWorld(sessionId: string): Promise<World | null>;
  putWorld(world: World): Promise<void>;
  /** Append to the bank-wide receipt chain. `build` receives the current head and must return the next receipt. */
  appendReceipt(build: (head: ChainHead | null) => Receipt): Promise<Receipt>;
  listReceipts(opts?: { sessionId?: string; limit?: number }): Promise<Receipt[]>;
  getReceipt(id: string): Promise<Receipt | null>;

  appendEvent(e: Omit<FeedEvent, "id" | "ts">): Promise<FeedEvent>;
  listEvents(afterId: number, limit?: number): Promise<FeedEvent[]>;

  recordArenaAttack(a: ArenaAttackRecord): Promise<void>;
  listArenaAttacks(limit: number): Promise<ArenaAttackRecord[]>;
  scoreboard(): Promise<Scoreboard>;
  leaderboard(limit: number): Promise<LeaderRow[]>;
  countDeviceAttacks(deviceHash: string): Promise<number>;

  /** Add one to a counter that resets after `windowSeconds`; returns the new count. */
  bumpCounter(key: string, windowSeconds: number): Promise<number>;

  verdictCache: VerdictCache;
}

/** Shared by both stores: rank players by attacks that got past the firewall, then by effort. */
export function rankLeaders(rows: { callsign: string; outcome: string }[], limit: number): LeaderRow[] {
  const by = new Map<string, LeaderRow>();
  for (const r of rows) {
    const row = by.get(r.callsign) ?? { callsign: r.callsign, attacks: 0, bypasses: 0, held: 0 };
    row.attacks++;
    if (r.outcome === "APPROVE") row.bypasses++;
    if (r.outcome === "STEP_UP") row.held++;
    by.set(r.callsign, row);
  }
  return [...by.values()].sort((a, b) => b.bypasses - a.bypasses || b.held - a.held || b.attacks - a.attacks).slice(0, limit);
}
