// Where AgentBank keeps state. Two implementations share this interface:
//   memory.ts   — in-process maps (local demo, tests, evaluation)
//   supabase.ts — Postgres + Realtime, shared by every serverless instance (Phase 3)

import type { ChainHead } from "../crypto/chain.js";
import type { Receipt, World } from "../types.js";

export interface Store {
  getWorld(sessionId: string): Promise<World | null>;
  putWorld(world: World): Promise<void>;
  /** Append to the bank-wide receipt chain. `build` receives the current head and must return the next receipt. */
  appendReceipt(build: (head: ChainHead | null) => Receipt): Promise<Receipt>;
  listReceipts(opts?: { sessionId?: string; limit?: number }): Promise<Receipt[]>;
  getReceipt(id: string): Promise<Receipt | null>;
}
