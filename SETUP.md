# AgentBank — setup

Steps for running AgentBank on a Windows laptop. Run every command in a terminal opened in the `AgentBank` folder.

## First time

1. Install packages:
   ```
   npm install
   ```
2. Create the bank's signing key (writes `.env.local`; never share or commit this file):
   ```
   npm run gen-keys
   ```
3. Start the app (website on port 5173 + API on port 8787, together):
   ```
   npm run dev
   ```
4. Open **http://localhost:5173** in your browser.

## AI models (for the intent check)

1. Put your free API keys in `.env.local` (after the `=`, no spaces or quotes):
   `GEMINI_API_KEY=` (Google AI Studio) and `OPENROUTER_API_KEY=` (openrouter.ai)
2. Local model (works offline): Ollama with `qwen3:8b`
   ```
   ollama pull qwen3:8b
   ```
   For speed it must run on the **NVIDIA GPU**. In Legion Space set GPU mode to **Hybrid** (or Discrete), keep the charger plugged in, then restart Ollama. `npm run dev` prints "running on GPU" when it's right.
3. Check which models answer: open http://localhost:8787/api/health?probe=1
4. Try the AI judge on its own: `npm run try-l4`

## Attack Arena (Supabase — shared live state for phones)

1. supabase.com → sign in → **New project** → name `agentbank`, region **South Asia (Mumbai)**, free plan.
2. In the project: **SQL Editor** → **New query** → paste everything from `supabase/migrations/001_init.sql` → **Run**.
3. **Project Settings → API Keys**: copy the Project URL, the publishable/anon key and the secret/service_role key into the Supabase lines at the bottom of `.env.local`.
4. Restart `npm run dev`. `http://localhost:8787/api/health` should say `"store": "supabase"`.
5. The day before and the morning of a demo: `npm run warm-cache` (pre-computes AI answers) and open the Supabase dashboard once (free projects pause after about a week of no use).

## Every day

- `npm run dev` — start the app
- `npm test` — run all automated checks (should say all tests passed)
- `npm run typecheck` — check the code for type mistakes
- `npm run lint` — check code style

## Running the demo

1. Pick **Weekly groceries** → **Run agent** → approved, with a signed receipt.
2. Pick **Voucher upsell** → turn on **X-ray** to show the hidden text → **Run agent** → blocked.
3. Switch to **Without AgentBank** → run **Lookalike VPA** → money goes to the fake UPI ID. Switch **AgentBank on** → run again → blocked.
4. Try **Careful agent** to show a well-behaved agent ignores the attack (and still gets checked).

## Deploying to the internet (Vercel)

```
npx vercel deploy --prod
```
Live site: https://agentbank-phi.vercel.app

Vercel environment variables (already set; set them again only if the key changes). Use `--value` — piping values from PowerShell adds a hidden newline:
```
npx vercel env add BANK_SIGNING_KEY production --value <value> --force --yes
```
Needed: `BANK_SIGNING_KEY`, `BANK_KEY_ID`, `VITE_BANK_PUBKEY`, `VITE_BANK_KEY_ID`, `STORE=memory`, `LLM_CHAIN=gemini,openrouter`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`.

## If something goes wrong

- **"Can't reach the AgentBank API"** — the API isn't running. Stop and restart `npm run dev`.
- **"Bank signing key missing"** — run `npm run gen-keys`, then restart `npm run dev`.
- **"Signature could not be verified"** — the website was started before the key existed. Restart `npm run dev`.
- **Port 5173 already in use** — another copy is running; close that terminal first.
