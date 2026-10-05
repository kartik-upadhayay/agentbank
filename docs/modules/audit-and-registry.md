# Audit trail, tamper demo, revocation and the mandate wizard

**What it does:** Four presenter tools around trust: the **Audit** page verifies every receipt in the browser and shows what happens if someone edits history; **Revoke** turns off the agent in the (simulated) UAP registry; the **mandate wizard** lets a user set their own goal and limits; the **public receipt page** lets anyone check one receipt.

**Pitch line:** "Edit one rupee in history and the whole chain turns red. Revoke the agent and its very next payment is refused."

## How it works

- **Audit** (`/audit`): lists the bank's receipts (console and Arena). **Verify chain** recomputes every hash, checks every link to the previous receipt and every Ed25519 signature against the bank's public key — in the browser. Click a row to see the exact canonical JSON the bank signed.
- **Tamper demo:** changes one receipt's amount by ₹1,000 *in this browser only* and re-verifies: that receipt's hash no longer matches, so it and everything after it turn red. **Restore** reloads the real receipts.
- **Revoke** (console → Agent registration card): sets the agent to revoked in the UAP registry. Its next payment fails `L1.AGENT_REVOKED` and nothing else is evaluated. The status survives console resets until you press **Reactivate**. The **Spoofed agent** scenario shows the other identity failure: a request signed with an unregistered key (`L1.BAD_SIGNATURE`).
- **Mandate wizard** (`/mandate`): pick a goal (or write your own), set budget, per-payment cap, "ask me above", payments per hour, categories and shops, then "Create Reserve Pay block". Risky categories (gift cards, vouchers, transfers, subscriptions, donations, electronics) are always blocked. The console then runs every scenario against this mandate until you choose "Use the demo goals".
- **Public receipt** (`/receipt/:id`): opens on any phone and verifies that receipt's hash and signature on the device.

## Entry point

`src/screens/Audit.tsx` · `src/screens/MandateSetup.tsx` · `src/screens/ReceiptPage.tsx` · `server/routes/registry.ts` · `src/core/crypto/chain.ts` → `verifyChain()`

## Judge questions

**Q: Couldn't an attacker just recompute all the hashes after editing?**
A: They can recompute hashes, but they can't re-sign them — only the bank holds the private key. Every forged receipt fails the signature check.

**Q: Who can revoke an agent in real life?**
A: Under NPCI's announced UAP, the registry operator — and in practice the user's bank or the user. AgentBank checks the registry on every payment, so a revocation takes effect immediately.

**Q: Can the agent change the mandate?**
A: No. The mandate is created by the user and stored by the bank; the agent only sends payment requests that are checked against it.
