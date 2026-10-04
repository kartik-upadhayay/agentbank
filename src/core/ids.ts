// Prefixed random ids, e.g. "req_7k2m9q4x1z8c". The prefix tells you what the id is for:
// mdt_ mandate · agt_ agent · req_ payment request · dec_ decision · rcp_ receipt · ses_ session

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz"; // Crockford base32: no i, l, o, u

export type IdPrefix = "mdt" | "agt" | "req" | "dec" | "rcp" | "ses" | "rsv" | "wld" | "ord";

export function randomString(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += ALPHABET[b % 32];
  return s;
}

export function newId(prefix: IdPrefix, length = 12): string {
  return `${prefix}_${randomString(length)}`;
}

/** Simulated 12-digit UPI transaction reference (UTR). */
export function newUtr(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => String(b % 10)).join("");
}
