// Creates the bank's Ed25519 signing key and writes it into .env.local.
// Run once:  npm run gen-keys      (use --force to replace existing keys)
// The secret key stays on the server; the public key is shipped to the browser
// (VITE_BANK_PUBKEY) so any device can verify receipts independently.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { generateKeyPair, keyFingerprint } from "../src/core/crypto/sign.js";

const file = ".env.local";
const force = process.argv.includes("--force");
const current = existsSync(file) ? readFileSync(file, "utf8") : "";

if (/^BANK_SIGNING_KEY=.+/m.test(current) && !force) {
  console.log("Keys already exist in .env.local — nothing changed. Use --force to replace them.");
  process.exit(0);
}

const bank = generateKeyPair();
const keyId = `bank-${keyFingerprint(bank.publicKeyB64)}`;
const values: Record<string, string> = {
  BANK_SIGNING_KEY: bank.secretKeyB64,
  BANK_KEY_ID: keyId,
  VITE_BANK_PUBKEY: bank.publicKeyB64,
  VITE_BANK_KEY_ID: keyId,
};

let next = current;
for (const [k, v] of Object.entries(values)) {
  const line = `${k}=${v}`;
  const re = new RegExp(`^${k}=.*$`, "m");
  next = re.test(next) ? next.replace(re, line) : `${next}${next && !next.endsWith("\n") ? "\n" : ""}${line}\n`;
}
writeFileSync(file, next);
console.log(`Wrote bank signing key ${keyId} to .env.local`);
