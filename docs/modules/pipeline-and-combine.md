# Firewall pipeline and decision rules

**What it does:** Runs the four layers cheapest-first, times each one, and turns their results into one decision: **APPROVE**, **BLOCK** or **STEP-UP** (ask the user).

**Pitch line:** "The AI can only say no. It can never overrule a rule."

## How it works

- Order: **L1 identity → L2 mandate rules → L3 injection scan → L4 intent judge**. The console animates them in exactly this order with the real measured latency.
- **L1 fails** → stop: block, and don't evaluate anything else.
- **L2 or L3 fails** → block. L4 (the AI judge, which costs time and an API call) is skipped.
- **L4 can only downgrade**: pass → step-up or block. It can never turn a rule block into an approval.
- **L4 errors or times out** → step-up "intent couldn't be verified": the system **fails closed**, the user decides.
- Any **warning** → step-up. Everything passes → approve.

L3 and L4 are plugged in from outside (`PipelineLayers`), so the evaluation can run "rules only", "rules + scan" and "full" ablations from the same code.

## Entry point

`src/core/engine/pipeline.ts` → `evaluatePayment()` · rules: `src/core/engine/combine.ts` · tests: `tests/combine.test.ts`

## Judge questions

**Q: What if the AI judge is tricked by a prompt injection?**
A: Worst case it says "approve" — but it can only approve what the rules already allowed. And it never sees raw page text, only structured fields (goal, cart, payee).

**Q: What happens when the AI service is down?**
A: The payment isn't silently approved or blocked — the user gets a step-up prompt. Rules-only protection still applies.

**Q: Why cheapest-first?**
A: Most attacks are caught by rules in under a millisecond, so we never pay for an AI call on an obvious attack. That keeps latency low and keeps us inside free API quotas.
