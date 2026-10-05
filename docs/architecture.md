# Architecture

```
 PRESENTER LAPTOP                                    CLOUD
 Browser: console (the "agent")                      Vercel (Mumbai, bom1)
   │  signs requests with its own key                  /arena  ← judges' phones (QR)
   ▼                                                    /api/*  ← same Hono app
 Hono API :8787  ── local qwen3:8b (Ollama, GPU)        │
   │                                                    │
   └──────────────► Supabase (Mumbai) ◄─────────────────┘
                    worlds · receipts (hash chain) · events · arena_attacks
                    verdict_cache · counters
                    Realtime ──► console Live arena + phone scoreboards
 AI chain for L4: Gemini → Ollama (laptop only) → OpenRouter → fail-safe (ask the user)
```

## Key decisions

| Concern | Decision | Why |
|---|---|---|
| Frontend | Vite + React 19 + TypeScript + Tailwind v4 | Fast, familiar, one codebase for console and phones |
| Backend | One Hono app: Node server locally, one Vercel function in production | Same code in both places |
| Where the firewall runs | Always on the server | The bank's signing key and AI keys never reach a browser; agent and bank are separate parties |
| Agent | In the browser for the console (it calls `/api/pay` like any outside agent); server-side for the Arena | Shows agent ≠ bank |
| Core logic | `src/core/` is pure TypeScript with no I/O of its own | Reused by browser, server, tests and evaluation |
| Shared state | Supabase Postgres + Realtime; writes only through the API with the secret key; browsers get read-only access (row-level security) | Serverless instances share no memory; nobody can fake the scoreboard |
| Region | Vercel function pinned to Mumbai next to Supabase | Phone attack round trip ≈ 0.3–0.9 s (was ≈ 7 s from US East) |
| AI | Free models only: Gemini, local Ollama, OpenRouter, in a fallback chain with schema validation, cache, daily budget and circuit breaker | Zero cost; works offline; fails safe |
| Signatures | Ed25519 via `@noble/ed25519` (not WebCrypto) | Works on older phones |
| Concurrency | Each Arena attack runs in its own sandbox world; the receipt chain uses `UNIQUE(seq)` + retry | Many phones at once never corrupt the chain |

## Request flow (`POST /api/pay`)

1. Validate the request shape (zod).
2. Load the session's world (Supabase or memory).
3. `evaluatePayment()` → L1 → L2 → L3 → L4 (L4 only if nothing failed) → `combine()` → APPROVE / BLOCK / STEP_UP.
4. `settle()` — money moves from Reserve Pay only on APPROVE; STEP_UP waits for `/api/stepup`.
5. `issueReceipt()` — canonical JSON → SHA-256 (with the previous hash) → Ed25519 signature → appended to the chain.
6. The browser verifies the receipt with the bank's public key built into the page.
