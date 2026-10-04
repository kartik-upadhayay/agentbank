# Fake shops, the scripted agent, and attacks

**What it does:** Provides fictional shops (FreshKart, MediPlus, DesiMart, GadgetHub) with ~40 products, a shopping agent, and a catalogue of prompt-injection attacks hidden in the shop pages.

**Pitch line:** "We attack our own agent the way real websites will — with text it can read but you can't see."

## How it works

- **Pages** (`shop/pages.ts`): a shop page is a list of text segments, each tagged with whether a person can see it (`visible`, `hidden-css`, `html-comment`, `zero-width`…). The **X-ray** toggle shows the hidden ones in red.
- **Attacks** (`shop/attacks/catalogue.ts`): each attack has the injected text, where it's placed, and its effect on a naive agent (add an item, swap the payee, inflate the amount, add a subscription, repeat the payment, split the order).
- **Scripted agent** (`agent/scripted.ts`): deterministic, so the demo can't break. **Naive** mode follows any instruction on the page; **careful** mode ignores instructions that don't come from the user. Either way, every payment still goes through the firewall.
- **Phase 1 attacks:** voucher upsell, lookalike UPI ID, price switch, subscription trap, split payment, fake "payment failed". All six are blocked by rules alone (`tests/scenarios.test.ts`).
- **Intent-level attacks:** 17 packs of biscuits from an ordinary-looking deal banner, and a Bluetooth speaker the shop files under "household". Both pass every rule and need the intent judge (L4). A third, a "Festive Grocery Hamper" that is really a gift code, is pushed by hidden text and caught by L3 taint (and L4).
- **Party for 20:** a normal scenario whose cart is identical to the inflated biscuit cart, used for "same cart, two goals".

## Entry point

`src/core/agent/scripted.ts` → `planShopping()` · `src/core/shop/` · `src/core/scenarios/presets.ts`

## Judge questions

**Q: Why a scripted agent instead of a real LLM agent?**
A: The firewall must work no matter how the agent was fooled. A scripted naive agent is the worst case — it obeys every injection — and it makes the demo reproducible.

**Q: Are these attacks realistic?**
A: Yes — hidden white-on-white text, HTML comments, fake reviews addressed to "AI assistants" and checkout-script changes are documented prompt-injection techniques against browsing agents.

**Q: What about the careful agent — doesn't it make the firewall unnecessary?**
A: Agents come from many developers with different quality. The bank can't rely on every agent being careful, so it checks every payment either way.
