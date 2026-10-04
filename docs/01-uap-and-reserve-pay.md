# UAP and UPI Reserve Pay — what AgentBank models

AgentBank is **modelled on NPCI's announced Unified Agent Protocol and UPI Reserve Pay. Everything is simulated** — no real bank, UPI or NPCI API is called.

## NPCI Unified Agent Protocol (UAP)

- Announced at Global Fintech Fest, **10 September 2026**.
- A registry to verify AI agents that pay over UPI, define their **scope of authority** and **transaction limits** — about **₹15,000/month** for a fully delegated agent.
- Still needs RBI approval.
- In AgentBank: `src/core/rails/uap-registry.ts` (registry, scopes, monthly limit) and layer L1.

Sources:
- thecsrjournal.in/india-to-track-ai-agent-payments-with-new-upi-registry
- outlookbusiness.com/news/india-plans-ai-powered-upi-payments-framework-through-unified-agent-protocol
- indianpaycalculator.in/govt-news/ai-agents-upi-payments-npci-unified-agent-protocol-2026

## UPI Reserve Pay and agentic-payment pilots

- Razorpay + NPCI agentic-payment pilots on ChatGPT (Oct 2025, with BigBasket) and on Claude.
- They use **UPI Reserve Pay** — funds blocked once for multiple debits, about **₹10,000 cap, up to 90 days** — and UPI Circle.
- In AgentBank: `src/core/rails/reserve-pay.ts`; the mandate's budget is backed by a simulated Reserve Pay block.

Sources:
- medianama.com/2025/10/223-razorpay-npci-openai-agentic-payments-upi-chagpt/
- thepaypers.com/payments/news/razorpay-and-npci-launch-agentic-payments-on-claude

## Related rule change

- NPCI stopped **P2P UPI collect requests from 1 October 2025**. AgentBank's attacks therefore don't rely on P2P collect; agent payments to individuals are blocked as transfers (`L2.UNKNOWN_PAYEE`, `L2.P2P_NOT_ALLOWED`).

## How to say it on stage

"We've modelled this on NPCI's announced UAP and Reserve Pay. It's fully simulated today; the engine is designed to plug into the real registry once it's live."
