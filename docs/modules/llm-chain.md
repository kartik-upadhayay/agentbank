# The free-model chain (Gemini → local Ollama → OpenRouter)

**What it does:** Gets an answer for the intent judge from whichever free model is available, in a fixed order, and never lets a broken model break the demo.

**Pitch line:** "Zero cost, works offline, and fails safe."

## How it works

- **Providers** (`src/core/llm/`): three small adapters using plain `fetch`, no SDKs:
  - `ollama.ts` runs **qwen3:8b on the laptop GPU**. It is free, unlimited and works without wifi. JSON schema enforced, temperature 0, kept loaded for an hour. Thinking mode is off (`OLLAMA_THINK=false`): on, it was 5–30 s per answer and no more reliable.
  - `gemini.ts` uses the **Google AI Studio free tier** (`gemini-3.5-flash-lite`, then `gemini-3.8-flash`).
  - `openrouter.ts` uses **free OpenRouter models** (Gemma 4 31B, then Gemma 4 26B; a model that stops being free is skipped). The limit is 50 requests a day, so it's the last resort.
- **Order on the laptop: Gemini → Ollama → OpenRouter.** Measured on the demo cases (Oct 2026): Gemini judged all of them correctly in about 1 s. The local qwen3:8b on the RTX 5050 answers in about 2 s, approves normal shopping and blocks the off-goal speaker, but for the 17-biscuit cart it asks the user (STEP-UP) rather than blocking. If the wifi drops, the Gemini call fails instantly, the breaker skips it, and the local model takes over. Vercel has no GPU, so it uses Gemini → OpenRouter.
- **Chain** (`chain.ts`): tries providers in `LLM_CHAIN` order, validates every answer against the schema, repairs once, then moves on. If all fail, L4 reports an error and the payment goes to the user (STEP-UP).
- **Overall deadline: 15 s** (`L4_DEADLINE_MS`). Per-call timeouts alone add up across models, providers and the repair round. On 27 Oct 2026 a slow Gemini made one uncached check take 25 s. Past the deadline the chain stops, and the payment goes to the user (STEP-UP) instead of the screen waiting. Healthy answers take about 2 s.
- **Answer format:** the model writes its reasons and off-goal items *before* the verdict (schema field order). Small models judge better once they've written their reasoning down. The prompt also has four short worked examples from unrelated shops.
- **Circuit breaker** (`budget.ts`): a provider that times out or is unreachable is skipped for 2 minutes, so payments don't keep waiting for a dead model.
- **Daily budget** (`budget.ts`): stops at 45 OpenRouter / 200 Gemini calls a day, before the free limits, so the demo never hits a quota error.
- **Cache** (`cache.ts`): key = hash of (prompt version + structured input). The same question returns the stored answer instantly and is shown as **cached**. The console's **Live** toggle forces a fresh call.

Settings (in `.env.local`, or Vercel environment variables): `LLM_CHAIN`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_MS`, `GEMINI_MODEL`, `OPENROUTER_MODELS`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`. Vercel has no GPU, so it uses `LLM_CHAIN=gemini,openrouter`.

## Entry point

`server/deps.ts` → `firewallLayers()` builds the chain · `GET /api/health?probe=1` tests every provider

## Judge questions

**Q: What happens when the internet goes down on stage?**
A: Ollama answers from the laptop. If Ollama is also stopped, payments that pass the rules go to the user for approval: nothing unsafe gets through.

**Q: Free models change all the time. What then?**
A: Model names are settings, not code. `/api/health?probe=1` shows which ones answer; update the setting and restart.

**Q: Why not one big paid model?**
A: Zero budget, and a firewall shouldn't depend on one vendor. The chain shows the design works with any model that can return JSON.
