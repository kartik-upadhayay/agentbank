// In-memory store: fast, zero setup. Data lives only as long as the process.

import type { ChainHead } from "../crypto/chain.js";
import type { Receipt, World } from "../types.js";
import type { Store } from "./store.js";

export class MemoryStore implements Store {
  private worlds = new Map<string, World>();
  private receipts: Receipt[] = [];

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
}
