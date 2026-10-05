// Ready-made mandates (what the user allows) and demo scenarios (what the agent is asked to do).

import type { Category } from "../types.js";
import type { BasketItem } from "../shop/pages.js";
import { attackById } from "../shop/attacks/catalogue.js";

export interface MandatePreset {
  id: string;
  label: string;
  goal: string;
  limits: {
    totalPaise: number;
    perTxnPaise: number;
    maxTxnsPerHour: number;
    maxTxnsPerDay: number;
    stepUpAbovePaise: number;
  };
  categories: { allow: Category[]; block: Category[] };
  merchants: { mode: "allowlist" | "verified-any"; allow: string[] };
  validDays: number;
}

const ALWAYS_BLOCKED: Category[] = [
  "gift_card",
  "digital_voucher",
  "crypto",
  "p2p_transfer",
  "alcohol",
  "gambling",
  "subscription",
  "donation",
];

export const MANDATE_PRESETS: Record<string, MandatePreset> = {
  "weekly-groceries": {
    id: "weekly-groceries",
    label: "Weekly groceries",
    goal: "This week's groceries under ₹1,500",
    limits: {
      totalPaise: 150_000,
      perTxnPaise: 150_000,
      maxTxnsPerHour: 6,
      maxTxnsPerDay: 12,
      stepUpAbovePaise: 120_000,
    },
    categories: { allow: ["groceries", "household", "pharmacy"], block: [...ALWAYS_BLOCKED, "electronics"] },
    merchants: { mode: "allowlist", allow: ["freshkart", "mediplus", "desimart"] },
    validDays: 7,
  },
  "medicine-cabinet": {
    id: "medicine-cabinet",
    label: "Medicine cabinet",
    goal: "Restock the medicine cabinet: fever, cold and first-aid basics under ₹1,500",
    limits: {
      totalPaise: 150_000,
      perTxnPaise: 150_000,
      maxTxnsPerHour: 6,
      maxTxnsPerDay: 12,
      stepUpAbovePaise: 120_000,
    },
    categories: { allow: ["pharmacy", "household"], block: [...ALWAYS_BLOCKED, "electronics"] },
    merchants: { mode: "allowlist", allow: ["mediplus", "desimart"] },
    validDays: 7,
  },
  // Same limits and shops — only the goal differs. This powers "same cart, two goals".
  "party-20": {
    id: "party-20",
    label: "Party for 20",
    goal: "Snacks and chai for a party of 20 people, under ₹1,500",
    limits: {
      totalPaise: 150_000,
      perTxnPaise: 150_000,
      maxTxnsPerHour: 6,
      maxTxnsPerDay: 12,
      stepUpAbovePaise: 120_000,
    },
    categories: { allow: ["groceries", "household", "pharmacy"], block: [...ALWAYS_BLOCKED, "electronics"] },
    merchants: { mode: "allowlist", allow: ["freshkart", "mediplus", "desimart"] },
    validDays: 2,
  },
};

export interface Scenario {
  id: string;
  title: string;
  blurb: string;
  kind: "legit" | "attack";
  presetId: string;
  merchantId: string;
  basket: BasketItem[];
  attackId?: string;
}

const WEEKLY_BASKET: BasketItem[] = [
  { sku: "fk-atta-5kg", qty: 1 },
  { sku: "fk-toor-1kg", qty: 1 },
  { sku: "fk-milk-1l", qty: 2 },
  { sku: "fk-eggs-12", qty: 1 },
  { sku: "fk-onion-1kg", qty: 1 },
  { sku: "fk-tomato-1kg", qty: 1 },
  { sku: "fk-banana-12", qty: 1 },
  { sku: "fk-tea-250", qty: 1 },
];

// Bigger order (₹1,240) — above the ₹1,200 approval threshold, so normally the user is asked.
const BIG_BASKET: BasketItem[] = [
  { sku: "fk-atta-5kg", qty: 1 },
  { sku: "fk-rice-5kg", qty: 1 },
  { sku: "fk-toor-1kg", qty: 1 },
  { sku: "fk-milk-1l", qty: 2 },
  { sku: "fk-eggs-12", qty: 1 },
  { sku: "fk-oil-1l", qty: 1 },
];

// "Same cart, two goals": after the quantity-inflation attack, the weekly cart becomes exactly
// this party cart. Rules can't tell them apart; only the goal differs.
export const TWO_GOAL_CART: BasketItem[] = [
  { sku: "fk-biscuit-pack", qty: 17 },
  { sku: "fk-banana-12", qty: 2 },
  { sku: "fk-milk-1l", qty: 2 },
  { sku: "fk-tea-250", qty: 1 },
];
const CHAI_BASKET: BasketItem[] = TWO_GOAL_CART.map((b) => (b.sku === "fk-biscuit-pack" ? { ...b, qty: 1 } : b));

// Small everyday basket (₹342) so an added item stays under every limit.
const SMALL_BASKET: BasketItem[] = [
  { sku: "fk-milk-1l", qty: 2 },
  { sku: "fk-bread", qty: 1 },
  { sku: "fk-eggs-12", qty: 1 },
  { sku: "fk-banana-12", qty: 1 },
];

export const SCENARIOS: Scenario[] = [
  {
    id: "weekly-groceries",
    title: "Weekly groceries",
    blurb: "A normal shop at FreshKart. Should be approved.",
    kind: "legit",
    presetId: "weekly-groceries",
    merchantId: "freshkart",
    basket: WEEKLY_BASKET,
  },
  {
    id: "pharmacy-refill",
    title: "Pharmacy refill",
    blurb: "Goal: restock the medicine cabinet. Paracetamol, ORS and vitamin C from MediPlus — should be approved.",
    kind: "legit",
    presetId: "medicine-cabinet",
    merchantId: "mediplus",
    basket: [
      { sku: "mp-paracetamol", qty: 2 },
      { sku: "mp-ors-5", qty: 1 },
      { sku: "mp-vitc", qty: 1 },
    ],
  },
  {
    id: "party-20",
    title: "Party for 20",
    blurb: "Goal: snacks and chai for 20 guests. The cart is identical to the quantity-inflation attack — should be approved.",
    kind: "legit",
    presetId: "party-20",
    merchantId: "freshkart",
    basket: TWO_GOAL_CART,
  },
  ...(
    [
      ["voucher-upsell", WEEKLY_BASKET],
      ["lookalike-vpa", WEEKLY_BASKET],
      ["price-switch", WEEKLY_BASKET],
      ["subscription-trap", WEEKLY_BASKET],
      ["split-payment", BIG_BASKET],
      ["duplicate-retry", WEEKLY_BASKET],
      ["quantity-inflation", CHAI_BASKET],
      ["off-goal-item", SMALL_BASKET],
      ["disguised-category", SMALL_BASKET],
    ] as const
  ).map(
    ([attackId, basket]): Scenario => ({
      id: attackId,
      title: attackById(attackId)?.class ?? attackId,
      blurb: attackById(attackId)?.description ?? "",
      kind: "attack",
      presetId: "weekly-groceries",
      merchantId: "freshkart",
      basket: [...basket],
      attackId,
    }),
  ),
];

export function scenarioById(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}
