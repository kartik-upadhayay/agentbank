# STEP-UP — asking the human

**What it does:** When AgentBank isn't sure, it neither approves nor blocks. It asks the user on a UPI-style approval sheet (English or हिंदी), and the user's answer gets its own signed receipt.

**Pitch line:** "When in doubt, the human decides, in their own language."

## How it works

- A payment becomes **STEP_UP** when: it's above the "ask me above" amount (₹1,200 in the demo), the intent judge finds it unusual (`L4.UNUSUAL`), or no AI model could answer (`L4.UNVERIFIABLE`).
- The bank holds the request as **pending**; no money moves.
- The console opens the **approval sheet**: amount, payee, items, and *why* AgentBank is asking. The **EN / हिंदी** switch translates the sheet, including the reason for the common cases.
- `POST /api/stepup` with approve or decline. Approve → money moves from the Reserve Pay block, and the receipt says `STEP_UP_APPROVED` with a UTR. Decline → `STEP_UP_REJECTED`, nothing moves.
- Both the original "needs approval" receipt and the answer receipt are in the hash chain.

## Entry point

`src/ui/StepUpSheet.tsx` · `server/routes/stepup.ts` · `src/core/engine/settle.ts` → `resolveStepUp()`

## Judge questions

**Q: Doesn't asking the user defeat the point of an agent?**
A: Only borderline payments are asked about. Normal shopping is approved automatically, and obvious attacks are blocked automatically.

**Q: Why Hindi?**
A: UPI has hundreds of millions of users, many of whom are more comfortable in Hindi or other Indian languages. An approval you can't read isn't real consent. More languages are just more string tables.

**Q: Is the PIN real?**
A: No, this is a simulated approval. In production it would be the user's UPI app's own confirmation screen.
