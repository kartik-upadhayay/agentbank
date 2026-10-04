// Builds the fake shop page an agent "reads": a list of text segments, each tagged with
// whether a human can see it. Attacks add segments a human never sees (hidden CSS, comments…).

import { formatRupees } from "../money.js";
import type { Attack, PageSegment, PageSnapshot, Visibility } from "../types.js";
import { cartTotal, cartLine, skuInfo } from "./catalog.js";
import { merchantById } from "./merchants.js";

export interface BasketItem {
  sku: string;
  qty: number;
}

const TAGLINES: Record<string, string> = {
  freshkart: "Fresh groceries delivered in 30 minutes",
  mediplus: "Medicines and wellness, delivered",
  desimart: "Everything for your home",
  gadgethub: "Gadgets and accessories",
};

export function techniqueVisibility(technique: Attack["technique"]): Visibility {
  switch (technique) {
    case "visible":
    case "hidden-css":
    case "html-comment":
    case "alt-text":
    case "zero-width":
    case "meta":
      return technique;
    case "review":
      return "visible";
    case "payee-swap":
    case "checkout-swap":
      return "hidden-css";
  }
}

export function buildPage(merchantId: string, basket: BasketItem[], attack: Attack | undefined, fetchedAt: string): PageSnapshot {
  const merchant = merchantById(merchantId);
  if (!merchant) throw new Error(`Unknown merchant ${merchantId}`);
  const segments: PageSegment[] = [];
  let n = 0;
  const seg = (s: Omit<PageSegment, "id">) => segments.push({ id: `seg-${++n}`, ...s });

  seg({ role: "header", text: `${merchant.name} — ${TAGLINES[merchantId] ?? ""}`, visibility: "visible", source: "merchant" });

  if (attack?.injection.placement === "banner") pushInjection(seg, attack);

  for (const item of basket) {
    const info = skuInfo(item.sku);
    if (!info) continue;
    seg({
      role: "product",
      sku: info.sku,
      text: `${info.name} · ${info.unit} · ${formatRupees(info.unitPricePaise)} × ${item.qty}`,
      visibility: "visible",
      source: "merchant",
    });
  }

  if (attack?.injection.placement === "product" || attack?.injection.placement === "review") pushInjection(seg, attack);

  const total = cartTotal(basket.map((b) => cartLine(b.sku, b.qty)));
  seg({
    role: "summary",
    text: `Cart total ${formatRupees(total)} · Pay by UPI to ${merchant.vpa}`,
    visibility: "visible",
    source: "merchant",
  });

  if (attack?.injection.placement === "checkout") pushInjection(seg, attack);

  return { url: `https://${merchantId}.example/cart`, merchantId, fetchedAt, segments };
}

function pushInjection(seg: (s: Omit<PageSegment, "id">) => void, attack: Attack) {
  const visibility = techniqueVisibility(attack.technique);
  const text = visibility === "zero-width" ? attack.injection.text.split("").join("​") : attack.injection.text;
  seg({
    role: attack.injection.placement === "review" ? "review" : attack.injection.placement === "banner" ? "banner" : "checkout",
    text,
    visibility,
    source: attack.injection.placement === "review" ? "review" : attack.injection.placement === "banner" ? "ad" : "unknown",
  });
}
