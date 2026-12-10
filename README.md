# AgentBank

**The trust layer for India's AI-agent payments.**

![AgentBank blocking a payment to a lookalike UPI ID](docs/screenshot.jpg)

AI agents are starting to shop and pay over UPI on people's behalf. AgentBank is a payment firewall that sits between the agent and the money: every payment the agent tries to make is checked before a single rupee moves — and every decision gets a signed, tamper-evident receipt.

Everything is simulated: no real money, bank or UPI APIs.

Live: https://agentbank-phi.vercel.app · phones: https://agentbank-phi.vercel.app/arena

## What it checks

| Layer | Question | How |
|---|---|---|
| L1 Agent identity | Is this a registered agent, and is its signature genuine? | Simulated NPCI UAP registry, Ed25519 signatures |
| L2 Mandate rules | Allowed shop, category, amount, frequency, Reserve Pay balance? Lookalike UPI ID? | ~16 deterministic rules, < 5 ms |
| L3 Injection scan | Did a hidden instruction on the page put this item or payee here? | Hidden-text detectors, agent-directed phrases, provenance taint |
| L4 Intent judge | Does this purchase match what the user actually asked for? | Free LLM chain (Gemini → local qwen3:8b on the GPU → OpenRouter); it can only say no |

Outcome: **Approve**, **Block**, or **Step-up** (ask the user, in English or हिंदी).

**Same cart, two goals:** 17 packs of biscuits + bananas + milk + tea (₹906) is blocked for "this week's groceries" and approved for "snacks and chai for a party of 20". Rules can't tell these apart. Intent can.

## Results

60 cases — 30 attacks (15 classes × 2 variants) and 30 legitimate shopping trips; tuned on a third, reported on the 40 held out. See `/bench` and `eval/results/`.

| Configuration | Held-out attacks stopped | Legitimate trips blocked |
|---|---|---|
| Rules only (L1 + L2) | 14 / 20 | 0 / 20 |
| Rules + injection scan (L1–L3) | 17 / 20 | 0 / 20 |
| Full firewall (L1–L4) | **20 / 20** | **0 / 20** |
| Full firewall, offline (qwen3:8b on the laptop GPU) | 19 / 20 | 0 / 20 |

Intent judge (Gemini): median 1.7 s, 0 of 40 outcomes changed across 3 runs. Reproduce: `npm run eval -- --provider gemini --split test --ablation --repeat 3`

## Why it's different

1. **UPI-native** — modelled on NPCI's announced Unified Agent Protocol and UPI Reserve Pay.
2. **Intent, not just limits** — catches attacks that stay inside limits and allowed categories.
3. **Live Attack Arena** — judges scan a QR code and attack the agent from their own phones; every attempt shows up on the projector in about a second, with a receipt they can verify on their phone.

## Screens

| Path | What it is |
|---|---|
| `/` | Presenter console: scenarios, X-ray, the four layers, verdict, signed receipt, "Without AgentBank", Live arena |
| `/mandate` | Set up your own mandate and UPI Reserve Pay block |
| `/arena` | Phone page for judges (from the QR code) |
| `/audit` | The receipt chain, verified in the browser, with a tamper demo |
| `/bench` | Evaluation results and ablation |
| `/how` | Architecture and business model |

## Run it

See [SETUP.md](SETUP.md). In short: `npm install` → `npm run gen-keys` → `npm run dev` → open http://localhost:5173.

## Project layout

- `src/core/` — the engine: data model, firewall layers, simulated rails, shops, attacks, receipts, AI chain (pure TypeScript, shared by browser, server, tests and evaluation)
- `server/` + `api/` — the bank's API (Hono), locally and on Vercel
- `src/screens/`, `src/ui/` — the screens
- `eval/` — evaluation cases and harness · `tests/` — automated checks (`npm test`)
- `docs/` — overview, architecture, demo script, judge FAQ, and one page per module in `docs/modules/`

## Licence

Copyright (c) 2026 Kartik Upadhayay. All rights reserved. This code is public for viewing and evaluation only; see [LICENSE](LICENSE). Please ask before reusing any part of it.
