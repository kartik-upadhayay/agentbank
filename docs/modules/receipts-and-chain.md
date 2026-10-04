# Signed, hash-chained receipts

**What it does:** Every decision — approve, block, or even an unprotected payment — gets a receipt that the bank **signs**, and each receipt is **linked to the previous one** by its hash. Together they form a tamper-evident audit trail.

**Pitch line:** "Don't trust our server — check the receipt yourself, on your own phone."

## How it works

- **Canonical JSON:** the receipt is turned into a string with keys sorted and no spaces, so every device computes exactly the same bytes.
- **Hash:** SHA-256 of that string. Change any field — even one paisa — and the hash changes completely.
- **Chain:** each receipt stores the previous receipt's hash (`prevHash`). Editing an old receipt breaks every link after it, like tearing a page out of a numbered ledger.
- **Signature:** the bank signs each hash with its Ed25519 private key (kept only on the server). The browser verifies it with the bank's **public** key, which is built into the page — not fetched from the same server response.
- "Signature verified on this device ✓" on the console is that check running in the browser.

## Entry point

`src/core/crypto/chain.ts` → `buildReceipt()`, `verifyReceipt()`, `verifyChain()` · `src/core/crypto/canonical.ts`, `sign.ts` · tests: `tests/chain.test.ts`

## Judge questions

**Q: Why not just store decisions in a database?**
A: A database row can be edited quietly. A signed chain can't be changed without breaking signatures and links, so disputes ("I never approved that!") can be settled from the receipts alone.

**Q: Is this a blockchain?**
A: No — no mining, no tokens. It's the same idea as a bank's numbered ledger or Git's commit history: each entry commits to the one before it.

**Q: Why receipts for blocked payments?**
A: Blocked attempts are evidence. They show an agent (or a website) tried something, which is exactly what a bank, the user or a regulator wants to see.
