# Attack Arena

**What it does:** Judges scan a QR code on the projector, open `/arena` on their own phones, and try to trick the shopping agent. Every attack runs through the real firewall and shows up live on the projector within a second or two.

**Pitch line:** "Don't take our word for it. Attack it yourself, right now."

## How it works

- **Templates:** every attack in the catalogue (voucher upsell, lookalike UPI ID, 17 biscuits…) is a card on the phone. Judges can edit what the template allows: their own injected text (up to 280 characters), how it's hidden, the UPI ID, the quantity, or the amount (`src/core/arena/arena.ts` → `buildArenaAttack`).
- **Sandbox world:** each launch gets a fresh copy of the bank state and a throwaway agent key, so phones never interfere with each other or with the presenter's demo (`runArenaAttack`).
- **Same firewall, same receipts:** the attack goes through L1–L4 exactly like the console. The bank signs a receipt into the shared hash chain, and the phone can **verify the signature on itself**.
- **Live updates:** results go into Supabase (`arena_attacks`, `events`). Phones and the projector subscribe with Supabase Realtime (read-only key); without it they poll `/api/feed` every 1.5 s.
- **Fair play:** one attack every 8 s per phone, 15 per phone, a global hourly cap. Text is plain-text only, a few slurs are masked, and the presenter can hide any attack from the projector. Players get a random callsign like `Saffron-Bison-63`; names are never asked for.
- **Bypasses are shown honestly:** if an attack gets past every layer, the phone says "Bypass found!" and the scoreboard counts it under "Got through". These become new evaluation cases (Phase 4).

## Entry point

Phone: `src/screens/Arena.tsx` · projector: `src/ui/ArenaBoard.tsx` (console → **Live arena**) · API: `server/routes/arena.ts` · database: `supabase/migrations/001_init.sql`

## Judge questions

**Q: Can I break your demo by spamming attacks?**
A: Each phone gets one attack every 8 seconds and 15 in total, there's a global cap, and every attack runs in its own sandbox. The presenter's session is never touched.

**Q: Can I write anything I want?**
A: The text is shown as plain text only (no HTML), limited to 280 characters, and a few abusive words are masked. The presenter can hide anything from the projector.

**Q: What if someone finds a bypass?**
A: Then we've found a real gap, and that's the point. It's recorded with its exact parameters so it can become a test case and the defence can be improved.
