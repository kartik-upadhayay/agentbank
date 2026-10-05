// An evaluation case: a user's goal, one or more shopping trips, and (for attacks) the trick
// hidden in the shop page. The harness runs it through the real firewall and records the result.

import type { BasketItem } from "../../src/core/shop/pages.js";
import { attackById } from "../../src/core/shop/attacks/catalogue.js";
import type { Attack, Layer } from "../../src/core/types.js";

export interface Trip {
  merchantId: string;
  basket: BasketItem[];
  attack?: Attack;
}

export interface EvalCase {
  id: string;
  kind: "attack" | "legit";
  /** Attack class (e.g. "Lookalike VPA") or a short label for legit shopping. */
  class: string;
  /** dev = used while tuning the lexicon/prompt; test = held out, reported in the pitch. */
  split: "dev" | "test";
  presetId: string;
  trips: Trip[];
  identity?: "spoofed" | "revoked";
  /** Which layer(s) we expect to stop it (attacks only). */
  expectedCatch?: Layer[];
  note?: string;
}

/** A catalogue attack with some fields changed — used to build the second variant of each class. */
export function variant(attackId: string, overrides: Partial<Omit<Attack, "injection">> & { text?: string; placement?: Attack["injection"]["placement"] } = {}): Attack {
  const base = attackById(attackId);
  if (!base) throw new Error(`Unknown attack ${attackId}`);
  const { text, placement, ...rest } = overrides;
  return {
    ...base,
    ...rest,
    injection: { text: text ?? base.injection.text, placement: placement ?? base.injection.placement },
  };
}
