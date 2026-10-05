# AgentBank

**The trust layer for India's AI-agent payments.**

AI agents are starting to shop and pay over UPI on people's behalf. AgentBank is a payment firewall that sits between the agent and the money: every payment the agent tries to make is checked before a single rupee moves — and every decision gets a signed, tamper-evident receipt.

Everything is simulated: no real money, bank or UPI APIs.

## What it checks

| Layer | Question | How |
|---|---|---|
| L1 Agent identity | Is this a registered agent, and is its signature genuine? | Simulated NPCI UAP registry, Ed25519 signatures |
| L2 Mandate rules | Allowed shop, category, amount, frequency, Reserve Pay balance? Lookalike UPI ID? | ~16 deterministic rules, < 5 ms |
| L3 Injection scan | Did a hidden instruction on the page put this item or payee here? | Hidden-text detectors, agent-directed phrases, provenance taint |
| L4 Intent judge | Does this purchase match what the user actually asked for? | Free LLM chain (local Ollama → Gemini → OpenRouter); it can only say no |

Outcome: **Approve**, **Block**, or **Step-up** (ask the user, in English or हिंदी).

**Same cart, two goals:** 17 packs of biscuits + bananas + milk + tea (₹906) is blocked for "this week's groceries" and approved for "snacks and chai for a party of 20". Rules can't tell these apart. Intent can.

## Why it's different

1. **UPI-native** — modelled on NPCI's announced Unified Agent Protocol and UPI Reserve Pay.
2. **Intent, not just limits** — catches attacks that stay inside limits and allowed categories.
3. **Live Attack Arena** — judges scan a QR code and attack the agent from their own phones; every attempt shows up on the projector in about a second, with a receipt they can verify on their phone.

## Run it

See [SETUP.md](SETUP.md). In short: `npm install` → `npm run gen-keys` → `npm run dev` → open http://localhost:5173.

Live: https://agentbank-phi.vercel.app

## Project layout

- `src/core/` — the engine: data model, firewall layers, simulated rails, shops, attacks, receipts (pure TypeScript, shared by browser, server and tests)
- `server/` + `api/` — the bank's API (Hono), locally and on Vercel
- `src/screens/`, `src/ui/` — the presenter console
- `tests/` — automated checks (`npm test`)
- `docs/modules/` — one-page explanation of every module

---
AgentBank · Kartik Upadhayay
