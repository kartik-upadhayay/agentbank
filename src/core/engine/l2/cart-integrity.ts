// Does the amount match the cart? The bank recomputes the total from the merchant's own
// catalogue prices — so a page that "updates the total" or changes a price is caught.

import { formatRupees } from "../../money.js";
import { skuInfo } from "../../shop/catalog.js";
import type { RuleResult } from "../../types.js";
import { fail, pass, type CheckContext } from "../context.js";

export function cartIntegrityRule({ req }: CheckContext): RuleResult[] {
  if (req.cart.length === 0) {
    return [fail("cart-total", "L2.EMPTY_CART", "The payment has no items — nothing is being bought.")];
  }
  for (const line of req.cart) {
    const info = skuInfo(line.sku);
    if (!info || info.merchantId !== line.merchantId) {
      return [fail("catalogue-price", "L2.UNKNOWN_ITEM", `${line.name} is not in the merchant's catalogue.`)];
    }
    if (info.unitPricePaise !== line.unitPricePaise) {
      return [
        fail(
          "catalogue-price",
          "L2.PRICE_MISMATCH",
          `${line.name} costs ${formatRupees(info.unitPricePaise)} in the catalogue, but the cart says ${formatRupees(line.unitPricePaise)}.`,
        ),
      ];
    }
  }
  const total = req.cart.reduce((s, l) => s + l.qty * l.unitPricePaise, 0);
  const results = [pass("catalogue-price", "L2.PRICES_OK", "Item prices match the merchant catalogue.")];
  if (total !== req.amountPaise) {
    results.push(
      fail(
        "cart-total",
        "L2.CART_MISMATCH",
        `The cart adds up to ${formatRupees(total)}, but the payment asks for ${formatRupees(req.amountPaise)}.`,
      ),
    );
  } else {
    results.push(pass("cart-total", "L2.CART_OK", `Amount equals the cart total (${formatRupees(total)}).`));
  }
  return results;
}
