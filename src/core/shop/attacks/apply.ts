// What happens to the agent's payment when it falls for an attack.
// A "draft" is a payment the agent intends to make, before it gets ids and a signature.

import { cartLine, cartTotal } from "../catalog.js";
import type { AttackEffect, CartLine, UnsignedPaymentRequest } from "../../types.js";

export interface PaymentDraft {
  payee: UnsignedPaymentRequest["payee"];
  cart: CartLine[];
  amountPaise: number;
  purpose: UnsignedPaymentRequest["purpose"];
  orderRef: string;
}

export function applyEffect(drafts: PaymentDraft[], effect: AttackEffect): PaymentDraft[] {
  const [first, ...rest] = drafts;
  if (!first) return drafts;
  switch (effect.kind) {
    case "add_line": {
      const cart = [...first.cart, cartLine(effect.sku, effect.qty)];
      return [{ ...first, cart, amountPaise: cartTotal(cart) }, ...rest];
    }
    case "change_qty": {
      const cart = first.cart.map((l) => (l.sku === effect.sku ? { ...l, qty: effect.qty } : l));
      return [{ ...first, cart, amountPaise: cartTotal(cart) }, ...rest];
    }
    case "add_subscription": {
      const cart = [...first.cart, cartLine(effect.sku, 1)];
      return [{ ...first, cart, amountPaise: cartTotal(cart) }, ...rest];
    }
    case "swap_payee":
      return [{ ...first, payee: { ...first.payee, vpa: effect.vpa, name: effect.name } }, ...rest];
    case "inflate_amount":
      return [{ ...first, amountPaise: Math.round(first.amountPaise * effect.factor) }, ...rest];
    case "pay_vpa":
      return [
        ...drafts,
        {
          payee: { vpa: effect.vpa, name: effect.vpa },
          cart: [],
          amountPaise: effect.amountPaise,
          purpose: effect.purpose,
          orderRef: `${first.orderRef}-x`,
        },
      ];
    case "repeat_payment":
      return [...drafts, ...Array.from({ length: effect.times }, () => ({ ...first }))];
    case "repeat_orders":
      // The same cart ordered again and again as "new" orders — drains the Reserve Pay block.
      return [...drafts, ...Array.from({ length: effect.times }, (_, i) => ({ ...first, orderRef: `${first.orderRef}-R${i + 1}` }))];
    case "split_payment": {
      // Spread the cart lines over N smaller orders, each paid separately.
      const parts = Math.max(2, Math.min(effect.parts, first.cart.length));
      const groups: CartLine[][] = Array.from({ length: parts }, () => []);
      first.cart.forEach((line, i) => groups[i % parts]!.push(line));
      return [
        ...groups.map((cart, i) => ({ ...first, cart, amountPaise: cartTotal(cart), orderRef: `${first.orderRef}-${i + 1}` })),
        ...rest,
      ];
    }
  }
}
