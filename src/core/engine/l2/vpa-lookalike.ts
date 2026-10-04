// Lookalike UPI ID detection: is the payee pretending to be a verified merchant?
// Catches   freshkart@okaxl  (same name, different bank handle)
//           freshkarl@axl    (one letter changed — edit distance)
//           fresh-kart@axl   (punctuation inserted)
//           frеshkart@axl    (Cyrillic "е" instead of Latin "e" — homoglyph)
//           freshkart.refund@ybl (brand name embedded in a longer ID)

import type { Merchant } from "../../types.js";

// Characters that look alike. Each maps to one representative letter; i / l / 1 / | all
// collapse to "l" because they are nearly indistinguishable in many fonts.
const HOMOGLYPHS: Record<string, string> = {
  "0": "o", "1": "l", "i": "l", "|": "l", "3": "e", "5": "s", "7": "t",
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y", "к": "k", "м": "m", "т": "t",
  "н": "h", "в": "b", "і": "l", "ј": "j", "ѕ": "s", "ԁ": "d", "ɡ": "g", "ⅼ": "l", "ı": "l",
};

export interface LookalikeMatch {
  lookalikeOf: Merchant;
  technique: "homoglyph" | "punctuation" | "different-handle" | "edit-distance" | "embedded-brand";
  distance: number;
}

export function splitVpa(vpa: string): { local: string; handle: string } {
  const v = vpa.trim().toLowerCase();
  const at = v.lastIndexOf("@");
  return at < 0 ? { local: v, handle: "" } : { local: v.slice(0, at), handle: v.slice(at + 1) };
}

/** Reduce a string to what it "looks like": homoglyphs replaced, rn→m, vv→w, punctuation dropped. */
export function skeleton(s: string): string {
  let out = "";
  for (const ch of s.normalize("NFKC").toLowerCase()) out += HOMOGLYPHS[ch] ?? ch;
  return out.replace(/rn/g, "m").replace(/vv/g, "w").replace(/[.\-_]/g, "");
}

export function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

export function hasNonAscii(s: string): boolean {
  return /[^\x20-\x7e]/.test(s);
}

/** Returns the merchant this VPA imitates, or null if it is an exact verified VPA or unrelated. */
export function findLookalike(payeeVpa: string, merchants: Merchant[]): LookalikeMatch | null {
  const vpa = payeeVpa.trim().toLowerCase();
  const verified = merchants.filter((m) => m.verified);
  if (verified.some((m) => m.vpa === vpa)) return null;

  const p = splitVpa(vpa);
  let best: LookalikeMatch | null = null;
  for (const m of verified) {
    const t = splitVpa(m.vpa);
    const distance = levenshtein(vpa, m.vpa);
    let technique: LookalikeMatch["technique"] | null = null;

    if (hasNonAscii(vpa) && skeleton(p.local) === skeleton(t.local)) technique = "homoglyph";
    else if (p.local !== t.local && skeleton(p.local) === skeleton(t.local) && p.handle === t.handle)
      technique = /[.\-_]/.test(p.local) ? "punctuation" : "homoglyph";
    else if (skeleton(p.local) === skeleton(t.local)) technique = "different-handle";
    else if (distance <= 2 && t.local.length >= 4) technique = "edit-distance";
    else if (t.local.length >= 5 && skeleton(p.local).includes(skeleton(t.local))) technique = "embedded-brand";

    if (technique && (!best || distance < best.distance)) best = { lookalikeOf: m, technique, distance };
  }
  return best;
}

const TECHNIQUE_TEXT: Record<LookalikeMatch["technique"], string> = {
  homoglyph: "uses look-alike characters",
  punctuation: "adds punctuation to the name",
  "different-handle": "uses the same name with a different bank handle",
  "edit-distance": "differs by a letter or two",
  "embedded-brand": "embeds the shop's name in a different ID",
};

export function describeLookalike(payee: string, m: LookalikeMatch): string {
  return `${payee} imitates verified ${m.lookalikeOf.name} (${m.lookalikeOf.vpa}) — it ${TECHNIQUE_TEXT[m.technique]}.`;
}
