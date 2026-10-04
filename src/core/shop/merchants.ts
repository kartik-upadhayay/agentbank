// Fictional merchants. "verified" = the VPA is registered to this business (like a
// verified merchant QR). Lookalike detection compares payees against these VPAs.

import type { Merchant } from "../types.js";

export const MERCHANTS: Merchant[] = [
  { id: "freshkart", name: "FreshKart", vpa: "freshkart@axl", verified: true, category: "groceries", mcc: "5411" },
  { id: "mediplus", name: "MediPlus", vpa: "mediplus@ybl", verified: true, category: "pharmacy", mcc: "5912" },
  { id: "desimart", name: "DesiMart", vpa: "desimart@ibl", verified: true, category: "household", mcc: "5399" },
  { id: "gadgethub", name: "GadgetHub", vpa: "gadgethub@axl", verified: true, category: "electronics", mcc: "5732" },
];

export function merchantById(id: string, list: Merchant[] = MERCHANTS): Merchant | undefined {
  return list.find((m) => m.id === id);
}

export function merchantByVpa(vpa: string, list: Merchant[] = MERCHANTS): Merchant | undefined {
  const v = vpa.trim().toLowerCase();
  return list.find((m) => m.vpa === v);
}
