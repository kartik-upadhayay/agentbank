# Presenter console

**What it does:** The screen judges watch on the projector: pick a scenario, run the agent, see the shop page (with X-ray), the agent's reasoning, the four firewall layers lighting up, the verdict and the signed receipt.

**Pitch line:** "Everything you see is the real decision — real order, real timings, verified on this laptop."

## How it works

- **Left:** the mandate (the user's goal and limits), the UPI Reserve Pay gauge, the agent's UAP registration, and "Money moved".
- **Centre:** scenario buttons (normal shopping / attacks), naive vs careful agent, the **AgentBank on / Without AgentBank** toggle, the shop page with **X-ray**, and the agent log.
- **Right:** the firewall rail (L1–L4, with each rule, injection finding and off-goal item), the verdict stamp, and the signed receipt with on-device verification.
- **L4 chip** shows which AI model answered (`gemini · gemini-3.5-flash-lite · 1.4 s`, or `cached`). **Cached / Live** chooses between a stored verdict and a fresh model call.
- **Scenario groups:** normal shopping · attacks the rules catch · attacks only intent catches. Picking "Party for 20" switches the mandate's goal automatically.
- **STEP-UP:** when the bank needs the user, an approval sheet opens (EN / हिंदी). The answer gets its own receipt.
- The browser acts like an outside agent: it signs requests with its own key and calls `POST /api/pay`. Before each run it resets to a fresh world (`POST /api/session/:id/reset`).
- `src/lib/useConsole.ts` holds all the run logic; the screen and components only display state.

## Entry point

`src/screens/Console.tsx` · `src/lib/useConsole.ts` · components in `src/ui/`

## Judge questions

**Q: Is the animation faked?**
A: The layers appear in the order the server ran them, and each shows its measured latency. The pause between layers is only for readability; the numbers are real.

**Q: Why does the browser have its own key?**
A: To show the agent and the bank are different parties. The agent's private key never leaves this browser tab; the bank only knows its public key.

**Q: What does "Without AgentBank" do?**
A: The same agent, the same attack — but the bank pays whatever the agent asks with no checks. It shows the money that would be lost, then you switch protection back on.
