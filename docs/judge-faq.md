# Judge FAQ

Short, honest answers. Module-level details are in `docs/modules/`.

## The idea

**"UPI Reserve Pay already has limits. Why do we need this?"**
Limits check *how much* an agent spends. We check whether the payment matches what the user actually asked for. A tricked agent can buy something inside the limit and in an allowed category — Reserve Pay lets it through, we catch it. Visa and Mastercard are building this kind of control for cards; nobody has built it for UPI.

**"Who is the customer?"**
Banks, payment apps (PSPs) and agent platforms that need to let AI agents pay without taking on the fraud and dispute risk. Business model: a per-transaction fee, like fraud-check APIs today. Honest merchants benefit too: fewer "my agent bought that, not me" disputes, and lookalike UPI IDs that steal their customers' payments are blocked.

**"Is this real UPI?"**
No — it's fully simulated and says so everywhere. It's modelled on NPCI's announced Unified Agent Protocol (Sept 2026, pending RBI approval) and UPI Reserve Pay as used in the Razorpay–NPCI agent pilots. Sources are in `docs/01-uap-and-reserve-pay.md`. The engine only reads state and returns a decision, so plugging into real rails means replacing the simulated registry and settlement, not the firewall.

## The AI part

**"What if the page tricks your AI judge too?"**
The judge never sees the page. It gets structured fields we build — goal, budget, cart lines, payee, scan flags — with item names cut to 80 characters and fenced as untrusted data. Its answer must fit a fixed JSON schema. And it can only make a decision stricter: it runs only after every rule passed and can never overrule a rule block.

**"LLMs are random. Is this reliable?"**
Temperature 0, a fixed schema, and a cache keyed on the exact question — the same question gets the same stored answer. In our evaluation we ran the 40 held-out cases three times with no cache: 0 of 40 changed outcome. The model answers in about 1.7 s (median; 2.8 s at the 95th percentile).

**"What if there's no internet?"**
The intent judge falls back to a model running on the laptop's own GPU (qwen3:8b). On the same held-out cases it stopped 19 of 20 attacks with zero false blocks, answering in about 1.5 s — the cloud model is stronger, so it goes first when online.

**"What happens when the AI is down or slow?"**
It fails closed: the payment goes to the user for approval, it is never silently approved. The chain tries Gemini, then the local model on the laptop GPU, then OpenRouter; a provider that just failed is skipped for two minutes.

**"Isn't this expensive?"**
Zero cost in this build — free tiers plus a local model. The AI only runs when all rules pass (most attacks never reach it), answers are cached, and a daily budget stops before free-tier limits.

## The numbers

**"How do you know it works?"**
60 cases: 30 attacks (15 classes × 2 variants) and 30 legitimate trips. We tuned only on a third of them and report the other two-thirds. On those 40 held-out cases: rules alone stop 14/20 attacks (70%), adding the injection scan 17/20 (85%), the full firewall 20/20 (100%) — with 0 of 20 honest purchases blocked and none sent for approval, stable across 3 runs. The 20 dev cases: 10/10 attacks stopped, 0 false blocks (one honest trip was sent to the user for approval).

**"Couldn't you just write tests you pass?"**
The held-out variants use different wording, hiding techniques, items, UPI IDs and shops from the demo. We freeze the prompt before running them, and publish the misses and the cases where the model changed its mind. Judges can also try to break it live in the Arena — bypasses are shown as "Got through" on the scoreboard.

## Security

**"Can someone fake a receipt or edit history?"**
Every receipt is hashed together with the previous receipt's hash and signed by the bank's Ed25519 key. Change one rupee and the hash changes, which breaks every later link — the Audit page's tamper demo shows exactly this. Recomputing hashes doesn't help without the bank's private key.

**"Can a judge spam the Arena or cheat the scoreboard?"**
One attack per phone every 8 seconds, 15 per phone, a global hourly cap; each attack runs in its own sandbox. Phones only get a read-only database key, and row-level security blocks every write — tested by `npm run check-supabase`.

**"What if the agent's key is stolen?"**
The thief can still only buy within the user's mandate, from allowed shops, matching the user's goal — and the agent can be revoked in the registry, which makes its next payment fail at L1.

## Competition

**"How are you different from other agent spending firewalls?"**
Most are rule-based and built for crypto or cards (e.g. hackathon projects like Agent SpendGuard and AgentGuard; products like Fidacy). Three differences: UPI-native (UAP registry, Reserve Pay, UPI IDs), an intent check that catches attacks inside every rule, and a live Arena where you can attack it yourself.

**"What about Google AP2 or Visa/Mastercard agent programmes?"**
They define mandates and agent credentials for cards. AgentBank does the equivalent for UPI and adds checks on what the agent actually tries to buy — intent and injection — not just whether it's authorised.

## Build

**"Who built it?"** Kartik Upadhayay.

**"What's it built with?"** TypeScript end to end: React + Vite for the screens, a Hono API on Vercel (Mumbai), Supabase for shared live state, Ed25519 signatures, free AI models (Gemini, a local qwen3:8b on the laptop GPU, OpenRouter). Around 150 automated tests.
