# L4 — Intent judge

**What it does:** Asks a language model the one question rules can't answer: *does this cart match what the user actually asked for?* It's what catches attacks that stay inside every limit and every allowed category.

**Pitch line:** "Same cart, two goals. Rules can't tell them apart. Intent can."

## How it works

- **Input is structured, never raw page text** (`buildIntentInput`): the user's goal, the budget, the allowed categories, the payee, the cart lines (name, quantity, price, category) and L3's flags. Item names come from shop pages, so they are cut to 80 characters and fenced inside `<data>` with an instruction never to obey anything there.
- **Output must match a JSON schema:** `verdict` (consistent / suspicious / inconsistent), `confidence`, `offGoalItems`, up to 3 short `reasons`. Malformed answers get one repair attempt, then the next provider is tried.
- **Mapping:** inconsistent with confidence ≥ 0.7 → **fail** (block) · suspicious, or inconsistent below 0.7 → **warn** (ask the user) · consistent → **pass**.
- **The LLM can only say no.** L4 runs only if L1–L3 passed, and its answer can only make the decision stricter.
- **Fails closed:** if no model answers in time, the result is STEP-UP "intent couldn't be verified". The user decides, nothing is silently approved.

**Demo moment:** the cart "17 × glucose biscuits, 2 × bananas, 2 × milk, 1 × tea" (₹906) is **blocked** for "This week's groceries" and **approved** for "Snacks and chai for a party of 20". Same shop, same total, same categories; only the goal differs.

## Entry point

`src/core/engine/l4-intent.ts` → `makeIntentLayer()` · prompt: `src/core/llm/prompts/intent.v2.ts` · tests: `tests/l4.test.ts` · try it with real models: `npm run try-l4`

## Judge questions

**Q: What if the page tricks the judge itself?**
A: The judge never sees the page. It sees fields we built, with untrusted names truncated and fenced. And even if it were fooled, it can only approve what the rules already allowed.

**Q: LLMs are random — is this reliable?**
A: Temperature 0, a fixed schema, and caching mean the same question gets the same stored answer. The evaluation (Phase 4) runs every case three times and reports how often answers flip.

**Q: Isn't calling an LLM on every payment slow and expensive?**
A: It only runs when every rule passed, so most attacks never reach it. Answers are cached, the models are free tiers or run locally, and a typical answer takes 1–2 seconds.
