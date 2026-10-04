# Lookalike UPI ID detection

**What it does:** Catches payees that pretend to be a verified shop — `freshkart@okaxl` instead of `freshkart@axl`.

**Pitch line:** "A human might miss one letter. An agent will happily pay it. We never do."

## How it works

- The bank keeps the list of **verified merchant UPI IDs** (like verified merchant QR codes).
- An exact match is fine. Anything else is compared against every verified ID using five signals:
  1. **Same name, different bank handle** — `freshkart@okaxl`, `freshkart@ybl`
  2. **Punctuation added** — `fresh-kart@axl`, `fresh.kart@axl`
  3. **Look-alike characters (homoglyphs)** — Cyrillic `е` for Latin `e`, `1` for `i`, `rn` for `m`
  4. **One or two letters changed** (edit distance ≤ 2) — `freshkarl@axl`
  5. **Shop name embedded** — `mediplus.refund@ybl`
- Signals 2–3 work on a **"skeleton"**: the ID reduced to what it *looks like* (homoglyphs replaced, punctuation removed).
- Unrelated IDs (`ravi.sharma@okhdfc`) are not flagged here — they're caught as "not a verified merchant" instead.

## Entry point

`src/core/engine/l2/vpa-lookalike.ts` → `findLookalike()` · tests: `tests/vpa.test.ts`

## Judge questions

**Q: Wouldn't the merchant allow-list already block these?**
A: Yes, it would block them — but the reason matters. "Unknown payee" is vague; "this imitates FreshKart" tells the user they were being *phished*, and it works even in "any verified merchant" mode where there's no allow-list.

**Q: Can't attackers find a lookalike you don't detect?**
A: Possibly, which is why it's one layer of several. Even an undetected lookalike still fails "not a verified merchant".

**Q: Do real UPI IDs contain non-English letters?**
A: No — valid UPI IDs are plain ASCII, so any non-ASCII character that resembles a shop name is flagged immediately.
