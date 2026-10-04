// Shared server dependencies: the store and the bank's signing key. Created once per process.

import { MemoryStore } from "../src/core/store/memory.js";
import type { Store } from "../src/core/store/store.js";
import { env } from "./env.js";

let store: Store | null = null;

export function getStore(): Store {
  // Supabase store arrives in Phase 3; until then everything is in memory.
  if (!store) store = new MemoryStore();
  return store;
}

export function bankKey(): { secretKeyB64: string; keyId: string } {
  const e = env();
  if (!e.BANK_SIGNING_KEY) throw new Error("Bank signing key missing — run `npm run gen-keys` and restart.");
  return { secretKeyB64: e.BANK_SIGNING_KEY, keyId: e.BANK_KEY_ID };
}
