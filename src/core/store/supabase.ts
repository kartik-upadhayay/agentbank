// Supabase store: Postgres tables shared by every Vercel instance, the laptop and the phones.
// Uses the SECRET (service-role) key, so it must only ever run on the server.
// Tables are created by supabase/migrations/001_init.sql.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ChainHead } from "../crypto/chain.js";
import type { CachedVerdict, VerdictCache } from "../llm/cache.js";
import type { Receipt, World } from "../types.js";
import { rankLeaders, type ArenaAttackRecord, type FeedEvent, type LeaderRow, type Scoreboard, type Store } from "./store.js";

type AttackRow = {
  id: string;
  device_hash: string;
  callsign: string;
  template_id: string;
  params: Record<string, unknown>;
  outcome: ArenaAttackRecord["outcome"];
  caught_by: string | null;
  code: string | null;
  title: string;
  amount_paise: number;
  receipt_id: string | null;
  receipt_seq: number | null;
  hidden: boolean;
  created_at: string;
};

const toRecord = (r: AttackRow): ArenaAttackRecord => ({
  id: r.id,
  deviceHash: r.device_hash,
  callsign: r.callsign,
  templateId: r.template_id,
  params: r.params,
  outcome: r.outcome,
  caughtBy: r.caught_by,
  code: r.code,
  title: r.title,
  amountPaise: Number(r.amount_paise),
  receiptId: r.receipt_id,
  receiptSeq: r.receipt_seq === null ? null : Number(r.receipt_seq),
  hidden: r.hidden,
  createdAt: r.created_at,
});

function check<T>(res: { data: T; error: { message: string; code?: string } | null }, what: string): T {
  if (res.error) throw new Error(`Supabase ${what}: ${res.error.message}`);
  return res.data;
}

export class SupabaseStore implements Store {
  readonly kind = "supabase" as const;
  private db: SupabaseClient;
  verdictCache: VerdictCache;

  constructor(url: string, secretKey: string) {
    this.db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const db = this.db;
    this.verdictCache = {
      async get(key: string): Promise<CachedVerdict | null> {
        const { data } = await db.from("verdict_cache").select("verdict, provider, model, created_at").eq("key", key).maybeSingle();
        return data ? { verdict: data.verdict, provider: data.provider, model: data.model, createdAt: data.created_at } : null;
      },
      async set(key: string, v: CachedVerdict): Promise<void> {
        await db.from("verdict_cache").upsert({ key, verdict: v.verdict, provider: v.provider, model: v.model, created_at: v.createdAt });
      },
    };
  }

  async getWorld(sessionId: string): Promise<World | null> {
    const data = check(await this.db.from("worlds").select("state").eq("id", sessionId).maybeSingle(), "getWorld");
    return (data?.state as World | undefined) ?? null;
  }

  async putWorld(world: World): Promise<void> {
    check(await this.db.from("worlds").upsert({ id: world.sessionId, state: world, version: world.version, updated_at: new Date().toISOString() }), "putWorld");
  }

  async appendReceipt(build: (head: ChainHead | null) => Receipt): Promise<Receipt> {
    // Two writers may read the same head at once. UNIQUE(seq) lets only one win; the loser
    // re-reads the new head, rebuilds (new prevHash, new signature) and tries again.
    for (let attempt = 0; attempt < 6; attempt++) {
      const head = check(await this.db.from("receipts").select("seq, hash").order("seq", { ascending: false }).limit(1).maybeSingle(), "receipt head");
      const r = build(head ? { seq: Number(head.seq), hash: head.hash } : null);
      const { error } = await this.db.from("receipts").insert({
        seq: r.seq,
        id: r.id,
        session_id: r.sessionId,
        hash: r.hash,
        prev_hash: r.prevHash,
        body: r,
        signature: r.signature,
        key_id: r.keyId,
      });
      if (!error) return r;
      if (error.code !== "23505") throw new Error(`Supabase appendReceipt: ${error.message}`);
      await new Promise((res) => setTimeout(res, 40 + Math.random() * 120));
    }
    throw new Error("Supabase appendReceipt: too much contention, try again");
  }

  async listReceipts(opts: { sessionId?: string; limit?: number } = {}): Promise<Receipt[]> {
    let q = this.db.from("receipts").select("body").order("seq", { ascending: false }).limit(opts.limit ?? 200);
    if (opts.sessionId) q = q.eq("session_id", opts.sessionId);
    return (check(await q, "listReceipts") ?? []).map((r: { body: Receipt }) => r.body);
  }

  async getReceipt(id: string): Promise<Receipt | null> {
    const data = check(await this.db.from("receipts").select("body").eq("id", id).maybeSingle(), "getReceipt");
    return (data?.body as Receipt | undefined) ?? null;
  }

  async appendEvent(e: Omit<FeedEvent, "id" | "ts">): Promise<FeedEvent> {
    const row = check(await this.db.from("events").insert({ kind: e.kind, session_id: e.sessionId, payload: e.payload }).select().single(), "appendEvent");
    return { id: Number(row.id), ts: row.ts, kind: row.kind, sessionId: row.session_id, payload: row.payload };
  }

  async listEvents(afterId: number, limit = 50): Promise<FeedEvent[]> {
    const rows = check(await this.db.from("events").select("*").gt("id", afterId).order("id").limit(limit), "listEvents") ?? [];
    return rows.map((row: { id: number; ts: string; kind: "arena"; session_id: string | null; payload: Record<string, unknown> }) => ({
      id: Number(row.id),
      ts: row.ts,
      kind: row.kind,
      sessionId: row.session_id,
      payload: row.payload,
    }));
  }

  async recordArenaAttack(a: ArenaAttackRecord): Promise<void> {
    check(
      await this.db.from("arena_attacks").insert({
        id: a.id,
        device_hash: a.deviceHash,
        callsign: a.callsign,
        template_id: a.templateId,
        params: a.params,
        outcome: a.outcome,
        caught_by: a.caughtBy,
        code: a.code,
        title: a.title,
        amount_paise: a.amountPaise,
        receipt_id: a.receiptId,
        receipt_seq: a.receiptSeq,
        hidden: a.hidden,
        created_at: a.createdAt,
      }),
      "recordArenaAttack",
    );
  }

  async listArenaAttacks(limit: number): Promise<ArenaAttackRecord[]> {
    const rows = check(await this.db.from("arena_attacks").select("*").eq("hidden", false).order("created_at", { ascending: false }).limit(limit), "listArenaAttacks");
    return (rows ?? []).map(toRecord);
  }

  async scoreboard(): Promise<Scoreboard> {
    const s = check(await this.db.from("scoreboard").select("*").single(), "scoreboard") as { attacks: number; blocked: number; held: number; got_through: number; players: number };
    return { attacks: s.attacks, blocked: s.blocked, held: s.held, gotThrough: s.got_through, players: s.players };
  }

  async leaderboard(limit: number): Promise<LeaderRow[]> {
    const rows = check(await this.db.from("arena_attacks").select("callsign, outcome").order("created_at", { ascending: false }).limit(2000), "leaderboard");
    return rankLeaders(rows ?? [], limit);
  }

  async countDeviceAttacks(deviceHash: string): Promise<number> {
    const { count, error } = await this.db.from("arena_attacks").select("id", { count: "exact", head: true }).eq("device_hash", deviceHash);
    if (error) throw new Error(`Supabase countDeviceAttacks: ${error.message}`);
    return count ?? 0;
  }

  async bumpCounter(key: string, windowSeconds: number): Promise<number> {
    const n = check(await this.db.rpc("bump_counter", { p_key: key, p_window_seconds: windowSeconds }), "bumpCounter");
    return Number(n);
  }
}
