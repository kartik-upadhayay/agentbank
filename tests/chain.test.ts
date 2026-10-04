import { describe, expect, it } from "vitest";
import { canonical } from "../src/core/crypto/canonical.js";
import { buildReceipt, GENESIS_HASH, verifyChain, verifyReceipt } from "../src/core/crypto/chain.js";
import { generateKeyPair } from "../src/core/crypto/sign.js";
import type { Receipt } from "../src/core/types.js";

const bankKeys = generateKeyPair();
const bank = { secretKeyB64: bankKeys.secretKeyB64, keyId: "bank-test" };

function chainOf(n: number): Receipt[] {
  const out: Receipt[] = [];
  for (let i = 0; i < n; i++) {
    const last = out[out.length - 1];
    out.push(
      buildReceipt(
        {
          id: `rcp_${i}`,
          sessionId: "ses_test",
          decisionId: `dec_${i}`,
          requestId: `req_${i}`,
          outcome: i % 2 ? "BLOCK" : "APPROVE",
          amountPaise: 10_000 * (i + 1),
          payeeVpa: "freshkart@axl",
          agentId: "agt_test",
          mandateId: "mdt_test",
          checks: [{ layer: "L1", status: "pass", code: "L1.OK" }],
          issuedAt: new Date(2026, 9, 5, 10, i).toISOString(),
        },
        last ? { seq: last.seq, hash: last.hash } : null,
        bank,
      ),
    );
  }
  return out;
}

describe("canonical JSON", () => {
  it("is independent of key order and drops undefined", () => {
    expect(canonical({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: undefined } })).toBe('{"a":{"d":[1,{"y":2,"z":1}]},"b":1}');
  });
});

describe("receipt chain", () => {
  it("links receipts and verifies", () => {
    const chain = chainOf(5);
    expect(chain[0]!.prevHash).toBe(GENESIS_HASH);
    expect(chain[3]!.prevHash).toBe(chain[2]!.hash);
    const v = verifyChain(chain, bankKeys.publicKeyB64);
    expect(v.ok).toBe(true);
    expect(v.results.every((r) => r.trusted)).toBe(true);
  });

  it("tampering with one amount breaks the chain from that receipt onwards", () => {
    const chain = chainOf(6);
    chain[2] = { ...chain[2]!, amountPaise: 1 };
    const v = verifyChain(chain, bankKeys.publicKeyB64);
    expect(v.ok).toBe(false);
    expect(v.firstBadSeq).toBe(3);
    expect(v.results.map((r) => r.trusted)).toEqual([true, true, false, false, false, false]);
  });

  it("re-hashing a tampered receipt still fails: signature and next link", () => {
    const chain = chainOf(3);
    const forged = buildReceipt({ ...chain[1]!, amountPaise: 1 }, { seq: chain[0]!.seq, hash: chain[0]!.hash }, { ...generateKeyPair(), keyId: "evil" } as never);
    chain[1] = forged;
    const v = verifyChain(chain, bankKeys.publicKeyB64);
    expect(v.firstBadSeq).toBe(2);
  });

  it("rejects a signature from another key", () => {
    const [r] = chainOf(1);
    expect(verifyReceipt(r!, bankKeys.publicKeyB64)).toEqual({ hashOk: true, signatureOk: true });
    expect(verifyReceipt(r!, generateKeyPair().publicKeyB64).signatureOk).toBe(false);
  });
});
