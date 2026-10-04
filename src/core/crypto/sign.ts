// Ed25519 digital signatures (the same algorithm used by SSH keys and many banks' APIs).
// A secret key signs; anyone with the public key can check the signature.
// We use @noble/ed25519 (pure JS) instead of WebCrypto so older phones can verify too.

import * as ed from "@noble/ed25519";
import { sha256, sha512 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { canonical } from "./canonical.js";

ed.hashes.sha512 = sha512;

export function toB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export interface KeyPair {
  secretKeyB64: string;
  publicKeyB64: string;
}

export function generateKeyPair(): KeyPair {
  const { secretKey, publicKey } = ed.keygen();
  return { secretKeyB64: toB64(secretKey), publicKeyB64: toB64(publicKey) };
}

export function publicKeyFromSecret(secretKeyB64: string): string {
  return toB64(ed.getPublicKey(fromB64(secretKeyB64)));
}

/** Sign the canonical JSON form of any object. */
export function signObject(obj: unknown, secretKeyB64: string): string {
  const msg = utf8ToBytes(canonical(obj));
  return toB64(ed.sign(msg, fromB64(secretKeyB64)));
}

export function verifyObject(obj: unknown, signatureB64: string, publicKeyB64: string): boolean {
  try {
    const msg = utf8ToBytes(canonical(obj));
    return ed.verify(fromB64(signatureB64), msg, fromB64(publicKeyB64));
  } catch {
    return false;
  }
}

/** sha256 of the canonical JSON, as hex. Used for the receipt hash chain. */
export function hashObject(obj: unknown): string {
  return bytesToHex(sha256(utf8ToBytes(canonical(obj))));
}

/** Short fingerprint of a public key, e.g. "bank-3f9a1c". */
export function keyFingerprint(publicKeyB64: string): string {
  return bytesToHex(sha256(fromB64(publicKeyB64))).slice(0, 6);
}
