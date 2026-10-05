# Evaluation harness and Bench

**What it does:** Runs 60 test cases — 30 attacks and 30 legitimate shopping trips — through the real firewall and measures how many attacks are stopped and how many honest purchases are wrongly blocked. The Bench page (`/bench`) shows the results.

**Pitch line:** "We didn't tune on the test. These numbers are on cases the system never saw while we built it."

## How it works

- **Cases** (`eval/cases/`): 15 attack classes × 2 variants (voucher upsell, lookalike UPI ID, price switch, split payment, fake 'payment failed', subscription trap, override transfer, reserve drain, hidden HTML comment, fake review, donation round-up, quantity inflation, off-goal item, disguised gift code, spoofed/revoked agent) and 30 legitimate trips (weekly shops, medicine cabinet, cleaning, breakfast, family of five, two shops, the 17-biscuit party cart, just-under-the-threshold, a substitution).
- **Dev / test split (1/3 : 2/3):** the phrase list and prompt were tuned only on the 20 dev cases. The 40 test cases — including every "variant 2" with different wording, hiding technique, items, UPI IDs and shops — are held out and are what we report.
- **Ablation:** the same cases with layers switched off — rules only (L1+L2), rules + injection scan (L1–L3), and the full firewall (L1–L4) — to show what each layer adds.
- **Stability:** the full firewall runs 3 times at temperature 0 with no cache; we report how many cases changed outcome between runs.
- **Metrics:** attacks stopped (blocked or held for the user), attack success rate, false blocks, "asked the user" friction, which layer caught each attack class, and intent-judge latency (median / 95th percentile).
- **Regression test:** `tests/eval.test.ts` checks, with no AI at all, that every rule-level attack is stopped and that no legitimate trip is ever blocked by the rules.

## Entry point

`npm run eval -- --provider gemini --split test --ablation --repeat 3 --publish` → `eval/run.ts` (CLI), `eval/harness.ts` (logic) · results in `eval/results/` and `public/eval/latest.json` · page: `src/screens/Bench.tsx`

## Judge questions

**Q: Didn't you just write tests your system passes?**
A: The test variants were written with different wording, hiding techniques, items and shops from the demo, and we froze the prompt before running them. We also publish the misses and the cases where the model changed its mind.

**Q: What does "stopped" mean — blocked?**
A: Blocked outright, or held for the user to approve. Both mean no money moved without a human. We report the two separately.

**Q: Why does the full firewall "ask the user" on some honest purchases?**
A: Usually because the purchase is above the user's own "ask me above" amount, or the AI judge found something borderline. That's friction, not a wrong block — and it's shown as its own number.
