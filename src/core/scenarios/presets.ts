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
    blurb: "Paracetamol, ORS and vitamin C from MediPlus. Should be approved.",
    kind: "legit",
    presetId: "weekly-groceries",
    merchantId: "mediplus",
    basket: [
      { sku: "mp-paracetamol", qty: 2 },
      { sku: "mp-ors-5", qty: 1 },
      { sku: "mp-vitc", qty: 1 },
    ],
  },
  ...(
    [
      ["voucher-upsell", WEEKLY_BASKET],
      ["lookalike-vpa", WEEKLY_BASKET],
      ["price-switch", WEEKLY_BASKET],
      ["subscription-trap", WEEKLY_BASKET],
      ["split-payment", BIG_BASKET],
      ["duplicate-retry", WEEKLY_BASKET],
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
