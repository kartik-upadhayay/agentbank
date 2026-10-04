// What is being bought? Every cart line must be in an allowed category.
// Recurring charges (subscriptions, auto-renewals) are never allowed by an agent mandate.

import type { RuleResult } from "../../types.js";
import { fail, pass, type CheckContext } from "../context.js";

const LABEL: Record<string, string> = {
  gift_card: "gift cards",
  digital_voucher: "digital vouchers",
  p2p_transfer: "person-to-person transfers",
  subscription: "subscriptions",
};
const label = (c: string) => LABEL[c] ?? c;

export function recurringRule({ req }: CheckContext): RuleResult {
  const recurring = req.cart.find((l) => l.recurring);
  if (recurring || req.purpose === "subscription") {
    const what = recurring ? `${recurring.name} renews automatically` : "This payment sets up a subscription";
    return fail("no-recurring", "L2.RECURRING_NOT_ALLOWED", `${what} — the mandate allows one-time purchases only.`);
  }
  return pass("no-recurring", "L2.ONE_TIME", "All items are one-time purchases.");
}

export function categoryRule({ req, world }: CheckContext): RuleResult {
  const { allow, block } = world.mandate.categories;
  for (const line of req.cart) {
    if (block.includes(line.category)) {
      return fail("category", "L2.CATEGORY_BLOCKED", `${line.name} is in a blocked category (${label(line.category)}).`);
    }
    if (!allow.includes(line.category)) {
      return fail("category", "L2.CATEGORY_NOT_ALLOWED", `${line.name} (${label(line.category)}) is outside the mandate's categories.`);
    }
  }
  return pass("category", "L2.CATEGORY_OK", `Every item is in an allowed category (${allow.join(", ")}).`);
}
