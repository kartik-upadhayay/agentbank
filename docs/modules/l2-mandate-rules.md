# L2 — Mandate rules

**What it does:** Checks the payment against everything the user agreed to: who can be paid, what can be bought, how much, how often, and from which money. About 16 small rules, all deterministic, all in under 5 milliseconds.

**Pitch line:** "Most attacks die here, in under a millisecond, without any AI at all."

## How it works

- **Payee:** must be a verified merchant on the mandate's list. Unknown UPI IDs are person-to-person transfers and are blocked. Lookalike IDs are blocked (see `vpa-lookalike.md`).
- **Categories:** every cart item must be in an allowed category (groceries, household, pharmacy). Gift cards, vouchers, crypto, subscriptions, donations etc. are blocked. Auto-renewing items are never allowed.
- **Cart integrity:** the bank recomputes the total from the **merchant's own catalogue prices**, not from the page. If the page "updates the total" or changes a price, the numbers don't match.
- **Money:** per-payment cap, total budget, what's left in the UPI Reserve Pay block, and the agent's UAP monthly limit. Above ₹1,200 the user must approve personally (step-up).
- **Frequency:** the same order can't be paid twice ("payment failed, pay again" trick), too many attempts per hour are blocked, and a second payment to the same shop within 5 minutes looks like an order split to dodge approval.

The rules run in a fixed order so the **most specific reason** is shown first (e.g. "lookalike UPI ID" rather than just "unknown payee").

## Entry point

`src/core/engine/l2-mandate.ts` → `checkMandate()` · rules in `src/core/engine/l2/` (`merchant`, `category`, `cart-integrity`, `amount`, `velocity`, `vpa-lookalike`)

## Judge questions

**Q: UPI Reserve Pay already has limits. What's new?**
A: Limits check *how much*. We also check *to whom*, *for what*, *how often* and whether the amount matches the cart — and L4 checks whether it matches what the user actually asked for. A tricked agent can stay inside the limit; Reserve Pay lets it through, we don't.

**Q: Why not let an AI decide everything?**
A: Rules are instant, free, explainable and can't be talked out of a decision. We use them for everything that has a clear yes/no answer, and only ask the AI the one question rules can't answer: "is this what the user meant?"

**Q: Isn't the split-payment rule too strict for real shopping?**
A: It only fires for the *same* shop within 5 minutes, which real shoppers almost never need. Two different shops are fine. The window is one constant to tune with real data.
