// Arena rate limits, so a room full of phones can't flood the demo or the free AI quotas:
//   • one attack every 8 seconds per phone
//   • 15 attacks per phone in total
//   • a global cap per hour across everyone

import type { Store } from "../src/core/store/store.js";
import { env } from "./env.js";

export type LimitResult = { ok: true } | { ok: false; status: 429; message: string };

export async function checkArenaLimits(store: Store, deviceHash: string): Promise<LimitResult> {
  const e = env();
  // The three checks are independent, so ask the database all at once (one round trip, not three).
  const [recent, total, hourly] = await Promise.all([
    store.bumpCounter(`arena:cooldown:${deviceHash}`, e.ARENA_COOLDOWN_SECONDS),
    store.countDeviceAttacks(deviceHash),
    store.bumpCounter("arena:global:hour", 3600),
  ]);
  if (recent > 1) return { ok: false, status: 429, message: `One attack every ${e.ARENA_COOLDOWN_SECONDS} seconds — try again in a moment.` };
  if (total >= e.ARENA_PER_DEVICE) return { ok: false, status: 429, message: `You've used all ${e.ARENA_PER_DEVICE} attacks for this phone. Thanks for testing!` };
  if (hourly > e.ARENA_HOURLY_CAP) return { ok: false, status: 429, message: "The arena is at its hourly limit. Try again shortly." };

  return { ok: true };
}
