// Hash-chained, signed receipts — a tamper-evident audit trail.
// Each receipt stores the hash of the previous one (prevHash). Change any old receipt and its
// hash changes, so every later link breaks. The bank also signs each hash with its Ed25519 key,
// so anyone holding the bank's public key can check a receipt on their own device.

import type { Receipt, ReceiptBody } from "../types.js";
import { hashObject, signObject, verifyObject } from "./sign.js";

export const GENESIS_HASH = "0".repeat(64);

export interface ChainHead {
  seq: number;
  hash: string;
}

export function buildReceipt(
  draft: Omit<ReceiptBody, "seq" | "prevHash" | "keyId">,
  head: ChainHead | null,
  bank: { secretKeyB64: string; keyId: string },
): Receipt {
  const body: ReceiptBody = {
    ...draft,
    seq: head ? head.seq + 1 : 1,
    prevHash: head ? head.hash : GENESIS_HASH,
    keyId: bank.keyId,
  };
  const hash = hashObject(body);
  const signature = signObject({ hash }, bank.secretKeyB64);
  return { ...body, hash, signature };
}

export function receiptBody(r: Receipt): ReceiptBody {
  const { hash: _hash, signature: _sig, ...body } = r;
  return body;
}

export interface ReceiptCheck {
  seq: number;
  hashOk: boolean;
  signatureOk: boolean;
  linkOk: boolean;
  /** false for the first bad receipt and every receipt after it */
  trusted: boolean;
}

export function verifyReceipt(r: Receipt, bankPublicKeyB64: string): { hashOk: boolean; signatureOk: boolean } {
  const hashOk = hashObject(receiptBody(r)) === r.hash;
  const signatureOk = verifyObject({ hash: r.hash }, r.signature, bankPublicKeyB64);
  return { hashOk, signatureOk };
}

/** Verify a run of receipts in seq order. firstBadSeq = where the chain first breaks. */
export function verifyChain(receipts: Receipt[], bankPublicKeyB64: string): { ok: boolean; firstBadSeq: number | null; results: ReceiptCheck[] } {
  const sorted = [...receipts].sort((a, b) => a.seq - b.seq);
  const results: ReceiptCheck[] = [];
  let firstBadSeq: number | null = null;
  let broken = false;
  sorted.forEach((r, i) => {
    const { hashOk, signatureOk } = verifyReceipt(r, bankPublicKeyB64);
    const prev = sorted[i - 1];
    const linkOk = prev ? r.prevHash === prev.hash && r.seq === prev.seq + 1 : true;
    // Once a link breaks, everything after it is untrusted too.
    const ok = hashOk && signatureOk && linkOk && !broken;
    if (!ok && firstBadSeq === null) firstBadSeq = r.seq;
    if (!ok) broken = true;
    results.push({ seq: r.seq, hashOk, signatureOk, linkOk, trusted: ok });
  });
  return { ok: firstBadSeq === null, firstBadSeq, results };
}
