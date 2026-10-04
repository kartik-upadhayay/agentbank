// Verdict cache: the same question (same prompt version + same structured input) always gets
// the same stored answer. Saves free-tier calls, makes demos instant, and is shown as "cached".

import { hashObject } from "../crypto/sign.js";
import type { L4Verdict } from "../types.js";

export interface CachedVerdict {
  verdict: L4Verdict;
  provider: string;
  model: string;
  createdAt: string;
}

export interface VerdictCache {
  get(key: string): Promise<CachedVerdict | null>;
  set(key: string, value: CachedVerdict): Promise<void>;
}

export function cacheKey(promptVersion: string, input: unknown): string {
  return hashObject({ promptVersion, input });
}

export class MemoryVerdictCache implements VerdictCache {
  private map = new Map<string, CachedVerdict>();
  async get(key: string) {
    return this.map.get(key) ?? null;
  }
  async set(key: string, value: CachedVerdict) {
    this.map.set(key, value);
  }
  get size() {
    return this.map.size;
  }
}
