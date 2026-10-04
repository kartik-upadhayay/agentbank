// The demo agent's own signing key. It is created in this browser tab and never sent anywhere —
// only the public half is registered with the bank. That's what makes "agent ≠ bank" real.

import { generateKeyPair, type KeyPair } from "../core/crypto/sign";

const KEY = "agentbank.agentKey";

export function agentKeyPair(): KeyPair {
  try {
    const saved = sessionStorage.getItem(KEY);
    if (saved) return JSON.parse(saved) as KeyPair;
  } catch {
    /* storage unavailable — fall through to a fresh key */
  }
  const kp = generateKeyPair();
  try {
    sessionStorage.setItem(KEY, JSON.stringify(kp));
  } catch {
    /* ignore */
  }
  return kp;
}

export const BANK_PUBKEY: string = (import.meta.env.VITE_BANK_PUBKEY ?? "").trim();
export const BANK_KEY_ID: string = (import.meta.env.VITE_BANK_KEY_ID ?? "").trim();
