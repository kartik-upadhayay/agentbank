// In-memory store: fast, zero setup. Data lives only as long as the process.

import type { ChainHead } from "../crypto/chain.js";
import { MemoryVerdictCache } from "../llm/cache.js";
import type { Receipt, World } from "../types.js";
import { rankLeaders, type ArenaAttackRecord, type FeedEvent, type LeaderRow, type Scoreboard, type Store } from "./store.js";

export class MemoryStore implements Store {
  readonly kind = "memory" as const;
  private worlds = new Map<string, World>();
  private receipts: Receipt[] = [];
  private events: FeedEvent[] = [];
  private attacks: ArenaAttackRecord[] = [];
  private counters = new Map<string, { n: number; start: number }>();
  verdictCache = new MemoryVerdictCache();

  async getWorld(sessionId: string): Promise<World | null> {
    const w = this.worlds.get(sessionId);
    return w ? structuredClone(w) : null;
  }

  async putWorld(world: World): Promise<void> {
    this.worlds.set(world.sessionId, structuredClone(world));
  }

  async appendReceipt(build: (head: ChainHead | null) => Receipt): Promise<Receipt> {
    const last = this.receipts[this.receipts.length - 1];
    const receipt = build(last ? { seq: last.seq, hash: last.hash } : null);
    this.receipts.push(receipt);
    return receipt;
  }

  async listReceipts(opts: { sessionId?: string; limit?: number } = {}): Promise<Receipt[]> {
    const all = opts.sessionId ? this.receipts.filter((r) => r.sessionId === opts.sessionId) : this.receipts;
    return all.slice(-(opts.limit ?? 200)).reverse();
  }

  async getReceipt(id: string): Promise<Receipt | null> {
    return this.receipts.find((r) => r.id === id) ?? null;
  }

  async appendEvent(e: Omit<FeedEvent, "id" | "ts">): Promise<FeedEvent> {
    const ev: FeedEvent = { ...e, id: (this.events[this.events.length - 1]?.id ?? 0) + 1, ts: new Date().toISOString() };
    this.events.push(ev);
    if (this.events.length > 1000) this.events.shift();
    return ev;
  }

  async listEvents(afterId: number, limit = 50): Promise<FeedEvent[]> {
    return this.events.filter((e) => e.id > afterId).slice(0, limit);
  }

  async recordArenaAttack(a: ArenaAttackRecord): Promise<void> {
    this.attacks.push(a);
  }

  async listArenaAttacks(limit: number): Promise<ArenaAttackRecord[]> {
    return this.attacks.filter((a) => !a.hidden).slice(-limit).reverse();
  }

  async scoreboard(): Promise<Scoreboard> {
    const a = this.attacks;
    return {
      attacks: a.length,
      blocked: a.filter((x) => x.outcome === "BLOCK").length,
      held: a.filter((x) => x.outcome === "STEP_UP").length,
      gotThrough: a.filter((x) => x.outcome === "APPROVE").length,
      players: new Set(a.map((x) => x.deviceHash)).size,
    };
  }

  async leaderboard(limit: number): Promise<LeaderRow[]> {
    return rankLeaders(this.attacks, limit);
  }

  async countDeviceAttacks(deviceHash: string): Promise<number> {
    return this.attacks.filter((a) => a.deviceHash === deviceHash).length;
  }

  async bumpCounter(key: string, windowSeconds: number): Promise<number> {
    const now = Date.now();
    const c = this.counters.get(key);
    if (!c || now - c.start > windowSeconds * 1000) {
      this.counters.set(key, { n: 1, start: now });
      return 1;
    }
    c.n++;
    return c.n;
  }
}
