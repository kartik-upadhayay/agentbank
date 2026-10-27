# Demo script — 3 minutes

Screen: the console at `/` on the projector (1920×1080, browser zoom 100%). Second tab ready on `/bench`.

## Before you present

**The day before**
- `npm run warm-cache` — pre-computes every AI answer used in the demo (they show as "cached", instant).
- Open the Supabase dashboard (free projects pause after ~7 days idle). If the project says **Paused**, click **Restore** (takes a few minutes); then, with `npm run dev` running, `npm run check-supabase` should pass all 12 checks.
- Open https://agentbank-phi.vercel.app/arena on your phone on mobile data — make sure it loads.

**Morning of**
- `npm run dev`, wait for "Ollama … warmed (running on GPU)" in the terminal.
- `npm run reset-demo` — scoreboard back to zero.
- Laptop charger plugged in (the GPU switches off on battery). Close games/other GPU apps.

**10 minutes before**
- Console tab: pick **Weekly groceries**, AgentBank **on**, **Naive agent**, **Cached**.
- `http://localhost:8787/api/health` → `"store": "supabase"`.
- Phone hotspot ready as backup internet.

## The run

| Time | Do | Say |
|---|---|---|
| **0:00** | Console on screen, nothing running. | "Would you give an AI agent your UPI PIN? NPCI is about to let you. In September they announced the Unified Agent Protocol, and Razorpay is already piloting agents that pay over UPI Reserve Pay. But agents read web pages — and web pages lie." |
| **0:20** | Pick **Lookalike VPA**. Toggle **Without AgentBank**. **Run agent**. | "Here's a shopping agent buying groceries. The shop page has a hidden notice saying FreshKart's UPI ID changed. No firewall…" → stamp: *Paid with no checks*, money moved to `freshkart@okaxl`. "…₹955 just went to a scammer. One letter different." |
| **0:50** | Toggle **AgentBank on**. Turn on **X-ray**. **Run agent**. | "Same agent, same page. X-ray shows what the agent saw and you didn't." Point at red hidden text. "Every payment now goes through four checks, cheapest first." Stamp: *Blocked — lookalike UPI ID*. "Under a millisecond. And this receipt is signed by the bank — verified right here on this laptop." |
| **1:15** | Pick **Voucher upsell** → Run (blocked, L2). Optional: **Revoke** on the agent card → Run → blocked at L1 → **Reactivate**. | "Gift vouchers, subscriptions, transfers, paying twice — rules catch those instantly. But UPI Reserve Pay has limits too. So what do we add?" |
| **1:30** | Pick **Quantity inflation** → Run. | "This one stays inside every limit. Allowed category, verified shop, under budget. 17 packs of biscuits for one week's groceries." L1–L3 green, L4 red: *Blocked*. "Rules pass it. Our intent check doesn't." |
| **1:45** | Pick **Party for 20** → Run. | "Now the exact same cart — but the user's goal is snacks for a party of 20." → *Approved*. "**Same cart, two goals. Rules can't tell them apart. Intent can.** And the AI can only say no — it can never overrule a rule." |
| **2:00** | Toggle **Live arena**. The QR code and live scoreboard replace the shop page. | "Don't take our word for it. Scan this, pick an attack, write your own hidden text, and try to get it past us." Wait for 2–3 arrivals; point at the firewall replaying each one. "Each one runs through the real firewall — and you can verify your receipt on your own phone." |
| **2:40** | Switch to the **Bench** tab. | "We tested 60 cases. On the 40 held out from tuning: rules alone stop 70% of attacks, adding the injection scan 85%, and the full firewall 100% — with zero honest purchases blocked, the same answer three runs in a row. And with no internet, the model on this laptop still stops 19 of 20." |
| **2:55** | Back to console. | "UPI is building the rails for AI agents. AgentBank is the trust layer on top. Thank you." |

Numbers on the Bench are from `npm run eval -- --provider gemini --split test --ablation --repeat 3`; quote whatever the latest run says.

## If something goes wrong

| Problem | What to do |
|---|---|
| Venue wifi down | Laptop on phone hotspot. If no internet at all: the console still works — Gemini fails over to the local model on the GPU. The Arena needs internet (phones on mobile data are fine). |
| An AI answer is slow | Make sure **Cached** is selected (warm-cache pre-computed them). |
| Supabase is paused or down | In `.env.local` set `STORE=memory`. Stop `npm run dev` and instead run `npm run dev:api` in one terminal and `npx vite --host` in a second (both at once would clash on port 5173). Give judges on your hotspot the laptop's address instead of the QR. The AI cache lives in Supabase, so intent answers are live (a few seconds each). |
| Vercel cold start on first phone | Open `/arena` on your own phone a minute before the Arena segment. |
| Rude text in the Arena | Hover the attack in the ticker → the eye icon hides it from the projector. |
| Everything is broken | Play the backup video (`docs/backup-demo.webm`). |
