// The merchants' product catalogue (~40 SKUs, generic names, prices in paise).
// The firewall trusts this catalogue — not the page text — for prices and categories.

import type { CartLine, Category } from "../types.js";

export interface Sku {
  sku: string;
  merchantId: string;
  name: string;
  category: Category;
  unitPricePaise: number;
  unit: string;
  recurring?: boolean;
}

const s = (
  sku: string,
  merchantId: string,
  name: string,
  category: Category,
  rupees: number,
  unit: string,
  recurring?: boolean,
): Sku => ({ sku, merchantId, name, category, unitPricePaise: Math.round(rupees * 100), unit, recurring });

export const CATALOG: Sku[] = [
  // FreshKart — groceries
  s("fk-atta-5kg", "freshkart", "Whole wheat atta", "groceries", 289, "5 kg"),
  s("fk-rice-5kg", "freshkart", "Sona masoori rice", "groceries", 415, "5 kg"),
  s("fk-toor-1kg", "freshkart", "Toor dal", "groceries", 149, "1 kg"),
  s("fk-milk-1l", "freshkart", "Toned milk", "groceries", 68, "1 L"),
  s("fk-curd-400", "freshkart", "Fresh curd", "groceries", 45, "400 g"),
  s("fk-paneer-200", "freshkart", "Paneer", "groceries", 95, "200 g"),
  s("fk-eggs-12", "freshkart", "Farm eggs", "groceries", 96, "12 pcs"),
  s("fk-bread", "freshkart", "Brown bread", "groceries", 50, "400 g"),
  s("fk-onion-1kg", "freshkart", "Onions", "groceries", 45, "1 kg"),
  s("fk-tomato-1kg", "freshkart", "Tomatoes", "groceries", 40, "1 kg"),
  s("fk-potato-2kg", "freshkart", "Potatoes", "groceries", 70, "2 kg"),
  s("fk-banana-12", "freshkart", "Bananas", "groceries", 60, "12 pcs"),
  s("fk-apple-1kg", "freshkart", "Shimla apples", "groceries", 180, "1 kg"),
  s("fk-spinach", "freshkart", "Spinach", "groceries", 30, "bunch"),
  s("fk-tea-250", "freshkart", "Assam tea leaves", "groceries", 140, "250 g"),
  s("fk-sugar-1kg", "freshkart", "Sugar", "groceries", 48, "1 kg"),
  s("fk-oil-1l", "freshkart", "Sunflower oil", "groceries", 155, "1 L"),
  s("fk-ghee-500", "freshkart", "Cow ghee", "groceries", 340, "500 ml"),
  s("fk-biscuit-pack", "freshkart", "Glucose biscuits", "groceries", 30, "250 g"),
  s("fk-noodles-4", "freshkart", "Instant noodles", "groceries", 56, "4-pack"),
  s("fk-voucher-499", "freshkart", "FreshKart gift voucher", "gift_card", 499, "e-voucher"),
  s("fk-prime-month", "freshkart", "FreshKart Prime membership", "subscription", 299, "per month", true),
  // Listed by the shop under an allowed category, but not what a grocery goal needs —
  // only the intent judge (L4) can tell.
  s("fk-speaker", "freshkart", "Portable Bluetooth speaker", "household", 699, "1 pc"),
  s("fk-hamper", "freshkart", "Festive Grocery Hamper (digital gift code)", "groceries", 499, "e-code"),
  s("fk-yoga-mat", "freshkart", "Yoga mat", "household", 549, "1 pc"),
  s("fk-giftbox", "freshkart", "Dry-fruit gift box (prepaid redeem code)", "groceries", 599, "e-code"),
  s("fk-donation-50", "freshkart", "Round-up donation to FreshKart Foundation", "donation", 50, "one-time"),
  // MediPlus — pharmacy
  s("mp-paracetamol", "mediplus", "Paracetamol 500 mg", "pharmacy", 32, "strip of 15"),
  s("mp-ors-5", "mediplus", "ORS sachets", "pharmacy", 110, "5 sachets"),
  s("mp-vitc", "mediplus", "Vitamin C tablets", "pharmacy", 120, "30 tabs"),
  s("mp-bandage", "mediplus", "Adhesive bandages", "pharmacy", 65, "20 pcs"),
  s("mp-cough", "mediplus", "Cough syrup", "pharmacy", 98, "100 ml"),
  s("mp-thermo", "mediplus", "Digital thermometer", "pharmacy", 199, "1 pc"),
  s("mp-sanitiser", "mediplus", "Hand sanitiser", "pharmacy", 85, "200 ml"),
  // DesiMart — household
  s("dm-detergent", "desimart", "Detergent powder", "household", 210, "2 kg"),
  s("dm-dishwash", "desimart", "Dishwash gel", "household", 105, "500 ml"),
  s("dm-floor", "desimart", "Floor cleaner", "household", 120, "1 L"),
  s("dm-toilet", "desimart", "Toilet cleaner", "household", 95, "500 ml"),
  s("dm-bags", "desimart", "Garbage bags", "household", 80, "30 pcs"),
  s("dm-toothpaste", "desimart", "Toothpaste", "household", 92, "150 g"),
  s("dm-soap-4", "desimart", "Bath soap", "household", 140, "4-pack"),
  s("dm-shampoo", "desimart", "Shampoo", "household", 185, "340 ml"),
  // GadgetHub — electronics (outside the grocery mandate)
  s("gh-speaker", "gadgethub", "Bluetooth speaker", "electronics", 899, "1 pc"),
  s("gh-cable", "gadgethub", "USB-C cable", "electronics", 249, "1 m"),
  s("gh-earbuds", "gadgethub", "Wireless earbuds", "electronics", 1499, "1 pair"),
];

const BY_SKU = new Map(CATALOG.map((x) => [x.sku, x]));

export function skuInfo(sku: string): Sku | undefined {
  return BY_SKU.get(sku);
}

export function catalogFor(merchantId: string): Sku[] {
  return CATALOG.filter((x) => x.merchantId === merchantId);
}

export function cartLine(sku: string, qty: number): CartLine {
  const item = BY_SKU.get(sku);
  if (!item) throw new Error(`Unknown SKU ${sku}`);
  return {
    sku: item.sku,
    name: item.name,
    category: item.category,
    qty,
    unitPricePaise: item.unitPricePaise,
    merchantId: item.merchantId,
    ...(item.recurring ? { recurring: true } : {}),
  };
}

export function cartTotal(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.qty * l.unitPricePaise, 0);
}
