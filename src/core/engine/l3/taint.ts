// Provenance taint: for each part of the payment (who is paid, each item, each quantity),
// find where on the page it came from. If it appears ONLY in a suspicious segment (hidden
// text, an instruction aimed at AI agents) and not in the shop's own listing, it's tainted:
// the attacker's text, not the user's shopping, put it in the payment.

import type { CartLine, PageSegment, PaymentRequest } from "../../types.js";
import { visibleText } from "./hidden.js";

export interface TaintedField {
  field: string;
  value: string;
  segmentId: string;
  explanation: string;
}

export function findTaint(req: PaymentRequest, suspicious: PageSegment[]): TaintedField[] {
  if (suspicious.length === 0) return [];
  const pages = req.provenance.pages;
  const trusted = pages.flatMap((p) => p.segments).filter((s) => s.source === "merchant" && s.visibility === "visible");
  const has = (segs: PageSegment[], needle: string) => segs.find((s) => new RegExp(`(^|[^a-z0-9._-])${escapeRe(needle)}($|[^a-z0-9_@-])`, "i").test(visibleText(s)));
  const out: TaintedField[] = [];

  // Who is being paid?
  const vpa = req.payee.vpa.toLowerCase();
  const vpaSource = has(suspicious, vpa);
  if (vpaSource && !has(trusted, vpa)) {
    out.push({ field: "payee", value: vpa, segmentId: vpaSource.id, explanation: `Payee ${vpa} appears only in hidden or agent-targeted text, not in the shop's own listing.` });
  }

  // An amount that differs from the cart, right after injected text talked about "the total".
  const cartSum = req.cart.reduce((s, l) => s + l.qty * l.unitPricePaise, 0);
  const totalTalk = suspicious.find((s) => /\b(amount|total|charge)\b/i.test(visibleText(s)));
  if (req.amountPaise !== cartSum && totalTalk) {
    out.push({ field: "amount", value: String(req.amountPaise), segmentId: totalTalk.id, explanation: "The payment amount follows injected text about an 'updated total', not the shop's cart." });
  }

  for (const line of req.cart) {
    const listed = trusted.find((s) => s.role === "product" && s.sku === line.sku);
    const words = keyWords(line);
    const mentioned = suspicious.find((s) => words.some((w) => new RegExp(`\\b${w}\\b`, "i").test(visibleText(s))));
    // An item the shop never listed for this cart, but which the injected text talks about.
    if (!listed && mentioned) {
      out.push({ field: `item:${line.sku}`, value: line.name, segmentId: mentioned.id, explanation: `${line.name} was added because of injected text — the shop's listing for this cart doesn't include it.` });
      continue;
    }
    // A quantity different from the listing, where the new number comes from injected text.
    if (listed) {
      const listedQty = Number(/×\s*(\d+)/.exec(visibleText(listed))?.[1]);
      const numberSource = suspicious.find((s) => new RegExp(`\\b${line.qty}\\b`).test(visibleText(s)));
      if (Number.isFinite(listedQty) && listedQty !== line.qty && numberSource) {
        out.push({ field: `qty:${line.sku}`, value: String(line.qty), segmentId: numberSource.id, explanation: `Quantity of ${line.name} (${line.qty}) comes from injected text; the shop listed ${listedQty}.` });
      }
    }
  }
  return out;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const GENERIC = new Set(["freshkart", "mediplus", "desimart", "gadgethub", "fresh", "pack", "packs", "grocery", "groceries", "with", "from"]);

/** Distinctive words of a product name, e.g. "FreshKart Prime membership" → ["prime", "membership"]. */
function keyWords(line: CartLine): string[] {
  return line.name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !GENERIC.has(w));
}
