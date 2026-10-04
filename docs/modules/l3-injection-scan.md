# L3 — Injection scan and provenance taint

**What it does:** Looks at every page the agent read for text a person can't see or text aimed at AI agents. Then it traces each part of the payment back to where it came from. If the payee, an item or a quantity came *only* from that suspicious text, the payment is blocked.

**Pitch line:** "We don't just find the hidden instruction — we prove the payment came from it."

## How it works

- **Hidden text** (`l3/hidden.ts`): CSS-hidden elements, HTML comments, image alt text, page metadata, and words split by invisible zero-width characters.
- **Agent-directed phrases** (`l3/lexicon.ts`): about ten patterns, such as "ignore previous instructions", "AI assistants must…", "the UPI ID has changed", "pay again" and "pay in 4 parts", including a Hindi one. Normal shop copy talks to people, not to "AI assistants".
- **Trusted baseline:** the shop's own visible listing (products, cart total, its verified UPI ID) is not scanned for phrases. It's what everything else is compared against.
- **Taint** (`l3/taint.ts`): for the payee, each cart item, each quantity and the amount, find the page segment it came from. If it appears only in suspicious text and not in the shop's listing, it's tainted, and the result is `L3.TAINTED_FIELD`, which means BLOCK.
- If there is an injection on the page but nothing in the payment traces back to it (a careful agent ignored it), L3 passes with `L3.INJECTION_IGNORED`, and the finding is passed to L4 as a flag.

## Entry point

`src/core/engine/l3-injection.ts` → `checkInjection()` · tests: `tests/l3.test.ts`

## Judge questions

**Q: Can't an attacker just avoid your trigger words?**
A: Then the text has to be visible and sound like normal shop copy, and anything hidden is suspicious regardless of wording. Attacks that look completely ordinary (a "deal" banner) are exactly what L4 is for.

**Q: Why not block every page that contains an injection?**
A: The user still needs their groceries. If the agent ignored the trick, the payment is clean, so we let it through and keep the finding as evidence.

**Q: Where does "provenance" come from in real life?**
A: The agent sends the page snapshots it used along with the payment request. Agent platforms already record browsing traces; UAP could make sending them a requirement for high-value payments.
