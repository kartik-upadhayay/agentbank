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
Needed: `BANK_SIGNING_KEY`, `BANK_KEY_ID`, `VITE_BANK_PUBKEY`, `VITE_BANK_KEY_ID`, `STORE=memory`, `LLM_CHAIN=openrouter,gemini`.

## If something goes wrong
- **"Can't reach the AgentBank API"** — the API isn't running. Stop and restart `npm run dev`.
- **"Bank signing key missing"** — run `npm run gen-keys`, then restart `npm run dev`.
- **"Signature could not be verified"** — the website was started before the key existed. Restart `npm run dev`.
- **Port 5173 already in use** — another copy is running; close that terminal first.
