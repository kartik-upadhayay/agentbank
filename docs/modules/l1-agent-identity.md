# L1 — Agent identity

**What it does:** Before looking at *what* an agent wants to buy, AgentBank checks *who* is asking. The agent must be registered in the (simulated) NPCI UAP registry, its digital signature must be genuine, its registration must be active, and its registered scope must cover the shop it's paying.

**Pitch line:** "An unknown or revoked agent gets nothing — not even an explanation of why. It's stopped at the door."

## How it works

- Every agent has an **Ed25519 key pair** (the same kind of signature SSH and many bank APIs use). The private key stays with the agent; only the public key is registered with the bank.
- The agent **signs every payment request**. The bank re-checks the signature with the registered public key — change one rupee in the request and the signature no longer matches (`L1.BAD_SIGNATURE`).
- The registry entry has a **status** (active / suspended / revoked) and an **expiry date**. Revoking an agent makes its very next payment fail (`L1.AGENT_REVOKED`).
- Each signed request carries a random **nonce**. Sending the same signed request twice is a replay and fails (`L1.REPLAY`).
- **Scope:** the agent is registered for `shop.groceries`, `shop.household` and `shop.pharmacy`. A payment to an electronics shop is outside its scope (`L1.OUT_OF_SCOPE`).

In the demo, the agent's key is generated **in the browser** and never sent to the server — which shows the agent and the bank really are separate parties.

## Entry point

`src/core/engine/l1-identity.ts` → `checkIdentity()` · registry: `src/core/rails/uap-registry.ts`

## Judge questions

**Q: Is this the real UAP registry?**
A: No — it's a faithful simulation of what NPCI announced at Global Fintech Fest (Sept 2026): a registry of verified agents with scopes and monthly limits. When the real API exists, this layer swaps its lookup function and nothing else changes.

**Q: Why stop evaluating after L1 fails?**
A: An unregistered agent could be an attacker probing the rules. Telling it which mandate rule it would have broken leaks information. So L2–L4 are marked "not evaluated".

**Q: What if someone steals the agent's key?**
A: They still have to pass L2–L4: they can only buy within the user's mandate, from allowed shops, matching the user's goal. And the user (or bank) can revoke the key in one click.
