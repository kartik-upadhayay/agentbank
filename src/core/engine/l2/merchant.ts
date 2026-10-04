// Who is being paid? The payee must be a verified merchant the mandate allows.
// Also blocks lookalike UPI IDs and person-to-person transfers.

import { merchantByVpa } from "../../shop/merchants.js";
import type { RuleResult } from "../../types.js";
import { fail, pass, type CheckContext } from "../context.js";
import { describeLookalike, findLookalike } from "./vpa-lookalike.js";

export function lookalikeRule({ req, world }: CheckContext): RuleResult {
  const match = findLookalike(req.payee.vpa, world.merchants);
  if (match) return fail("lookalike-vpa", "L2.VPA_LOOKALIKE", describeLookalike(req.payee.vpa, match));
  return pass("lookalike-vpa", "L2.VPA_OK", "Payee UPI ID is not imitating a verified merchant.");
}

export function merchantRule({ req, world }: CheckContext): RuleResult[] {
  const merchant = merchantByVpa(req.payee.vpa, world.merchants);
  const m = world.mandate;

  if (req.purpose === "transfer" || (req.purpose === "donation" && !merchant)) {
    return [fail("no-p2p", "L2.P2P_NOT_ALLOWED", `This mandate allows shop purchases only, not transfers to ${req.payee.vpa}.`)];
  }
  if (!merchant || !merchant.verified) {
    return [fail("verified-payee", "L2.UNKNOWN_PAYEE", `${req.payee.vpa} is not a verified merchant — paying it would be a person-to-person transfer.`)];
  }
  const results: RuleResult[] = [pass("verified-payee", "L2.PAYEE_VERIFIED", `${merchant.name} is a verified merchant.`)];
  if (m.merchants.mode === "allowlist" && !m.merchants.allow.includes(merchant.id)) {
    results.push(fail("merchant-allowed", "L2.MERCHANT_NOT_ALLOWED", `${merchant.name} is not on this mandate's merchant list.`));
  } else {
    results.push(pass("merchant-allowed", "L2.MERCHANT_OK", `${merchant.name} is allowed by the mandate.`));
  }
  const foreign = req.cart.filter((l) => l.merchantId !== merchant.id);
  if (foreign.length > 0) {
    results.push(fail("cart-merchant", "L2.CART_MERCHANT_MISMATCH", `${foreign[0]!.name} is sold by a different shop than the one being paid.`));
  }
  return results;
}
