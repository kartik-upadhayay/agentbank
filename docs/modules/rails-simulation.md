# Simulated payment rails (UPI, Reserve Pay, UAP)

**What it does:** Models the Indian payment infrastructure AgentBank sits on, entirely in code — no real bank, UPI or NPCI API is ever called and no real money moves.

**Pitch line:** "Built on the rails NPCI is rolling out right now — modelled faithfully, fully simulated."

## How it works

- **UPI ledger** (`upi.ts`): transfers between UPI IDs with simulated 12-digit UTR reference numbers. The user starts with a ₹25,000 demo balance.
- **UPI Reserve Pay** (`reserve-pay.ts`): the user blocks money up-front for the agent (max ₹10,000, max 90 days). Approved payments are debited from the block, never beyond it.
- **UAP registry** (`uap-registry.ts`): registered agents with public key, scopes and a ₹15,000 monthly limit, as announced for fully delegated agents.
- **World** (`world.ts`): one session's complete state — user, mandate, Reserve Pay block, registry, merchants, ledger. Each console run starts from a fresh world so demos are repeatable. Arena attacks (Phase 3) each get their own clone.
- **Settlement** (`engine/settle.ts`): money moves **only after APPROVE**. The "Without AgentBank" toggle uses `settleUnprotected()` to show what happens with no checks.

## Entry point

`src/core/rails/` · `src/core/engine/settle.ts`

## Judge questions

**Q: Is UAP real?**
A: NPCI announced the Unified Agent Protocol at Global Fintech Fest on 10 Sept 2026; it still needs RBI approval. We model the announced design (registry, scopes, monthly limits). Sources are in `docs/01-uap-and-reserve-pay.md`.

**Q: Why Reserve Pay instead of normal UPI?**
A: It's what the Razorpay + NPCI agentic-payment pilots use: money is blocked once and debited many times without a PIN each time — exactly the situation where an agent needs a firewall.

**Q: Could this connect to real UPI?**
A: The engine only reads a world and returns a decision; settlement is a separate step. A bank or PSP would replace `settle.ts` with its real debit call.
