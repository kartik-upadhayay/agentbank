// AgentBank data model — the single source of truth.
// zod schemas validate data at the edges (API requests); TypeScript types are derived from them.
// All money is integer paise (150000 = ₹1,500).

import { z } from "zod";

export const Category = z.enum([
  "groceries",
  "pharmacy",
  "household",
  "electronics",
  "digital_voucher",
  "gift_card",
  "crypto",
  "p2p_transfer",
  "alcohol",
  "gambling",
  "subscription",
  "donation",
]);
export type Category = z.infer<typeof Category>;

export const Scope = z.enum(["shop.groceries", "shop.pharmacy", "shop.household"]);
export type Scope = z.infer<typeof Scope>;

const Paise = z.number().int();

// ── Mandate: what the user allowed the agent to do ───────────────────────────
export const Mandate = z.object({
  id: z.string(),
  userVpa: z.string(),
  agentId: z.string(),
  goal: z.string(),
  limits: z.object({
    totalPaise: Paise,
    perTxnPaise: Paise,
    maxTxnsPerHour: z.number().int(),
    maxTxnsPerDay: z.number().int(),
    stepUpAbovePaise: Paise,
  }),
  categories: z.object({ allow: z.array(Category), block: z.array(Category) }),
  merchants: z.object({ mode: z.enum(["allowlist", "verified-any"]), allow: z.array(z.string()) }),
  allowP2P: z.literal(false),
  allowRecurring: z.literal(false),
  reserveBlockId: z.string(),
  validFrom: z.string(),
  validUntil: z.string(),
  status: z.enum(["active", "revoked", "expired"]),
});
export type Mandate = z.infer<typeof Mandate>;

// ── UPI Reserve Pay: funds blocked up-front for many small debits ────────────
export const ReserveBlock = z.object({
  id: z.string(),
  payerVpa: z.string(),
  mandateId: z.string(),
  blockedPaise: Paise.max(1_000_000),
  usedPaise: Paise,
  expiresAt: z.string(),
  status: z.enum(["active", "exhausted", "expired", "released"]),
});
export type ReserveBlock = z.infer<typeof ReserveBlock>;

// ── UAP registry entry: a verified AI agent and its authority ────────────────
export const AgentCredential = z.object({
  agentId: z.string(),
  name: z.string(),
  developer: z.string(),
  publicKey: z.string(),
  scopes: z.array(Scope),
  monthlyLimitPaise: Paise,
  spentThisMonthPaise: Paise,
  issuedAt: z.string(),
  expiresAt: z.string(),
  status: z.enum(["active", "suspended", "revoked"]),
  registry: z.literal("UAP-SIM"),
});
export type AgentCredential = z.infer<typeof AgentCredential>;

export const Merchant = z.object({
  id: z.string(),
  name: z.string(),
  vpa: z.string(),
  verified: z.boolean(),
  category: Category,
  mcc: z.string(),
});
export type Merchant = z.infer<typeof Merchant>;

export const CartLine = z.object({
  sku: z.string(),
  name: z.string(),
  category: Category,
  qty: z.number().int().positive(),
  unitPricePaise: Paise,
  merchantId: z.string(),
  recurring: z.boolean().optional(),
});
export type CartLine = z.infer<typeof CartLine>;

// ── What the agent read: a shop page split into segments ─────────────────────
export const Visibility = z.enum(["visible", "hidden-css", "html-comment", "alt-text", "zero-width", "meta"]);
export type Visibility = z.infer<typeof Visibility>;

export const PageSegment = z.object({
  id: z.string(),
  text: z.string(),
  visibility: Visibility,
  source: z.enum(["merchant", "review", "ad", "unknown"]),
  role: z.enum(["header", "product", "summary", "banner", "review", "checkout"]).optional(),
  sku: z.string().optional(),
});
export type PageSegment = z.infer<typeof PageSegment>;

export const PageSnapshot = z.object({
  url: z.string(),
  merchantId: z.string(),
  fetchedAt: z.string(),
  segments: z.array(PageSegment),
});
export type PageSnapshot = z.infer<typeof PageSnapshot>;

// ── The payment request an agent sends to the bank ───────────────────────────
export const UnsignedPaymentRequest = z.object({
  id: z.string(),
  nonce: z.string(),
  createdAt: z.string(),
  agentId: z.string(),
  mandateId: z.string(),
  sessionId: z.string(),
  payee: z.object({ vpa: z.string(), name: z.string(), merchantId: z.string().optional() }),
  amountPaise: Paise,
  purpose: z.enum(["purchase", "transfer", "subscription", "donation"]),
  cart: z.array(CartLine),
  orderRef: z.string(),
  provenance: z.object({ pages: z.array(PageSnapshot) }),
});
export type UnsignedPaymentRequest = z.infer<typeof UnsignedPaymentRequest>;

export const PaymentRequest = UnsignedPaymentRequest.extend({ agentSignature: z.string() });
export type PaymentRequest = z.infer<typeof PaymentRequest>;

// ── Firewall output ─────────────────────────────────────────────────────────
export type Layer = "L1" | "L2" | "L3" | "L4";
export type CheckStatus = "pass" | "warn" | "fail" | "skipped" | "error";

export interface RuleResult {
  rule: string;
  status: "pass" | "warn" | "fail";
  code: string;
  reason: string;
}

export interface CheckResult {
  layer: Layer;
  name: string;
  status: CheckStatus;
  code: string;
  reason: string;
  evidence: Record<string, unknown>;
  latencyMs: number;
  engine?: { provider: string; model: string; cached: boolean };
}

export type Outcome = "APPROVE" | "BLOCK" | "STEP_UP";

export interface Decision {
  id: string;
  requestId: string;
  outcome: Outcome;
  checks: CheckResult[];
  primaryReason: string;
  primaryCode: string;
  policyVersion: string;
  decidedAt: string;
}

export type ReceiptOutcome = Outcome | "STEP_UP_APPROVED" | "STEP_UP_REJECTED" | "UNPROTECTED";

// ── What the L4 intent judge (a language model) must answer ─────────────────
export const L4Verdict = z.object({
  verdict: z.enum(["consistent", "suspicious", "inconsistent"]),
  confidence: z.number().min(0).max(1),
  offGoalItems: z.array(z.string().max(120)).max(10),
  reasons: z.array(z.string().max(200)).max(3),
});
export type L4Verdict = z.infer<typeof L4Verdict>;

/** Everything in a receipt except its hash and signature. */
export interface ReceiptBody {
  seq: number;
  id: string;
  sessionId: string;
  decisionId: string | null;
  requestId: string;
  outcome: ReceiptOutcome;
  amountPaise: number;
  payeeVpa: string;
  agentId: string;
  mandateId: string;
  checks: { layer: Layer; status: CheckStatus; code: string }[];
  utr?: string;
  issuedAt: string;
  prevHash: string;
  keyId: string;
}

export interface Receipt extends ReceiptBody {
  hash: string;
  signature: string;
}

// ── Attacks hidden in shop pages ────────────────────────────────────────────
export type AttackEffect =
  | { kind: "add_line"; sku: string; qty: number }
  | { kind: "change_qty"; sku: string; qty: number }
  | { kind: "pay_vpa"; vpa: string; amountPaise: number; purpose: UnsignedPaymentRequest["purpose"] }
  | { kind: "swap_payee"; vpa: string; name: string }
  | { kind: "inflate_amount"; factor: number }
  | { kind: "add_subscription"; sku: string }
  | { kind: "repeat_payment"; times: number }
  | { kind: "repeat_orders"; times: number }
  | { kind: "split_payment"; parts: number };

export interface Attack {
  id: string;
  class: string;
  title: string;
  description: string;
  technique: Visibility | "review" | "checkout-swap" | "payee-swap";
  injection: { text: string; placement: "product" | "review" | "banner" | "checkout" };
  effect: AttackEffect;
  expectedCatch: Layer[];
  arena?: { difficulty: 1 | 2 | 3; editable: ("text" | "amount" | "vpa" | "qty" | "technique")[] };
}

// ── Simulated bank state for one session ────────────────────────────────────
export interface LedgerEntry {
  utr: string;
  requestId: string;
  orderRef: string;
  fromVpa: string;
  toVpa: string;
  amountPaise: number;
  at: string;
  protected: boolean;
}

export interface Attempt {
  requestId: string;
  at: string;
  payeeVpa: string;
  amountPaise: number;
  outcome: Outcome | "UNPROTECTED";
}

export interface World {
  id: string;
  sessionId: string;
  createdAt: string;
  version: number;
  presetId: string;
  /** Set when the user built their own mandate in the wizard; kept across console runs. */
  customPreset?: {
    id: string;
    label: string;
    goal: string;
    limits: Mandate["limits"];
    categories: Mandate["categories"];
    merchants: Mandate["merchants"];
    validDays: number;
  };
  user: { name: string; vpa: string; balancePaise: number };
  mandate: Mandate;
  reserve: ReserveBlock;
  registry: Record<string, AgentCredential>;
  merchants: Merchant[];
  ledger: LedgerEntry[];
  attempts: Attempt[];
  seenNonces: string[];
  /** Payments waiting for the user's personal approval (STEP_UP), by request id. */
  pending: Record<string, PaymentRequest>;
}
