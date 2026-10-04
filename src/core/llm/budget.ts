// Free API tiers have daily limits. We stop a little before the limit so the demo never
// hits an error mid-pitch; the chain then falls through to the next provider.

import type { ProviderName } from "./provider.js";

export class DailyBudget {
  private day = "";
  private counts = new Map<ProviderName, number>();

  constructor(private limits: Partial<Record<ProviderName, number>>) {}

  private roll(now: Date) {
    // Count per India calendar day (UTC+5:30).
    const d = new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
    if (d !== this.day) {
      this.day = d;
      this.counts.clear();
    }
  }

  canSpend(p: ProviderName, now = new Date()): boolean {
    this.roll(now);
    const limit = this.limits[p];
    return limit === undefined || (this.counts.get(p) ?? 0) < limit;
  }

  spend(p: ProviderName, now = new Date()): void {
    this.roll(now);
    this.counts.set(p, (this.counts.get(p) ?? 0) + 1);
  }

  usage(): Record<string, { used: number; limit: number | null }> {
    const out: Record<string, { used: number; limit: number | null }> = {};
    for (const p of ["ollama", "openrouter", "gemini"] as ProviderName[]) {
      out[p] = { used: this.counts.get(p) ?? 0, limit: this.limits[p] ?? null };
    }
    return out;
  }
}
