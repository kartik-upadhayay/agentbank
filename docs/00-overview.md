# AgentBank — overview

**One line:** the trust layer for India's AI-agent payments — a UPI-native firewall that checks every payment an AI shopping agent tries to make, before any money moves.

## The problem

AI agents are starting to shop and pay on people's behalf. NPCI announced the Unified Agent Protocol (UAP) in September 2026, and Razorpay and NPCI are piloting agent payments using UPI Reserve Pay. But an agent reads web pages, and web pages can lie: hidden text, fake reviews and fake checkout notices can trick an agent into buying the wrong thing, paying the wrong UPI ID, or paying twice. Spending limits don't help when the trick stays inside the limit.

## What AgentBank does

Every payment request goes through four checks, cheapest first:

1. **L1 Agent identity** — registered in the (simulated) UAP registry, genuine signature, active, in scope.
2. **L2 Mandate rules** — verified payee (no lookalike UPI IDs), allowed categories, amount = cart total, caps, budget, Reserve Pay balance, frequency, no repeats or splits.
3. **L3 Injection scan** — finds hidden or agent-directed instructions and proves whether the payment came from them.
4. **L4 Intent judge** — a language model checks whether the cart matches the user's goal. It can only say no.

Outcome: **approve**, **block**, or **ask the user** (a UPI-style sheet in English or हिंदी). Every decision gets a **signed, hash-chained receipt** anyone can verify on their phone.

## What's different

- **UPI-native:** UAP registry, Reserve Pay, UPI IDs — competitors are crypto- or card-based.
- **Intent, not just limits:** catches attacks that stay inside every rule ("17 packs of biscuits" for a weekly shop; the same cart is approved for a party of 20).
- **Live Attack Arena:** judges attack it from their own phones and watch the result on the projector within a second.
- **Evidence:** an evaluation on held-out cases with an ablation (rules only vs + scan vs full) — see `/bench`.

## Where things are

| Screen | What it shows |
|---|---|
| `/` Console | The presenter demo: scenarios, X-ray, the four layers, verdict, receipt, "Without AgentBank", Live arena |
| `/mandate` | Set up your own mandate and Reserve Pay block |
| `/arena` | The phone page judges open from the QR code |
| `/audit` | The receipt chain, verified in the browser, with a tamper demo |
| `/bench` | Evaluation results |
| `/how` | Architecture and business model |

Code map: `src/core/` (the engine), `server/` + `api/` (the bank's API), `src/screens/` + `src/ui/` (the screens), `eval/` (evaluation), `tests/` (automated checks), `docs/modules/` (one page per module).

Everything is simulated: no real money, bank, UPI or NPCI system is involved.

*AgentBank · Kartik Upadhayay*
