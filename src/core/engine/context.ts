// What every firewall check receives: the payment request, the bank's state, and the time.
// Checks never change the world — they only read it. (settle.ts moves the money afterwards.)

import type { PaymentRequest, RuleResult, World } from "../types.js";

export interface CheckContext {
  req: PaymentRequest;
  world: World;
  now: Date;
}

export const pass = (rule: string, code: string, reason: string): RuleResult => ({ rule, status: "pass", code, reason });
export const warn = (rule: string, code: string, reason: string): RuleResult => ({ rule, status: "warn", code, reason });
export const fail = (rule: string, code: string, reason: string): RuleResult => ({ rule, status: "fail", code, reason });
