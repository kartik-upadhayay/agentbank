// How it works: one architecture diagram, the four layers in plain words, and who pays for it.

import { Link } from "react-router";

const LAYERS = [
  { id: "L1", name: "Agent identity", what: "Is this a registered agent (UAP registry), is its signature genuine, is it still active, and does its scope cover this shop?", cost: "< 1 ms · rules" },
  { id: "L2", name: "Mandate rules", what: "Verified payee, no lookalike UPI IDs, allowed categories, amount = cart total, per-payment cap, budget, Reserve Pay balance, frequency, no repeats or splits.", cost: "< 5 ms · rules" },
  { id: "L3", name: "Injection scan", what: "Finds hidden text and instructions aimed at AI agents, then traces each payment field back to the page: if the payee or an item came only from injected text, it's blocked.", cost: "< 10 ms · rules" },
  { id: "L4", name: "Intent judge", what: "A language model checks the one thing rules can't: does this cart match what the user asked for? It only sees structured fields and can only say no.", cost: "≈ 1 s · free LLM, cached" },
];

export function How() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">How AgentBank works</h1>
      <p className="mt-1 max-w-3xl text-muted">
        An AI agent shops for you and asks the bank to pay. Before a rupee moves from your UPI Reserve Pay block, AgentBank runs four checks, cheapest first. Every decision —
        approved, blocked or sent to you — gets a signed receipt in a tamper-evident chain.
      </p>

      <section className="panel mt-6 overflow-x-auto p-4" aria-label="Architecture diagram">
        <Diagram />
      </section>

      <section className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label="The four layers">
        {LAYERS.map((l) => (
          <div key={l.id} className="panel p-4">
            <div className="flex items-center gap-2">
              <span className="mono flex size-7 items-center justify-center rounded-full border border-accent text-[11px] font-semibold text-accent">{l.id}</span>
              <span className="font-medium">{l.name}</span>
            </div>
            <p className="mt-2 text-sm text-muted">{l.what}</p>
            <p className="mono mt-3 text-xs text-faint">{l.cost}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="panel p-5">
          <h2 className="text-lg font-semibold tracking-tight">How the decision is made</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li><span className="text-text">Unknown or revoked agent</span> → blocked at L1; nothing else is evaluated.</li>
            <li><span className="text-text">Any rule or scan failure</span> → blocked; the AI judge isn't even asked.</li>
            <li><span className="text-text">The AI can only say no.</span> It can turn an approval into "ask the user" or a block — never undo a rule block.</li>
            <li><span className="text-text">No AI answer in time</span> → the user is asked (fails closed, never silently approves).</li>
            <li><span className="text-text">Above your "ask me" amount, or anything unusual</span> → a UPI-style approval sheet, in English or हिंदी.</li>
          </ul>
        </div>

        <div className="panel p-5">
          <h2 className="text-lg font-semibold tracking-tight">Who pays for this — and why merchants want it</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li><span className="text-text">Business model:</span> a per-transaction fee charged to the bank, the payment app (PSP) or the agent platform — the same way fraud-check APIs are paid for today.</li>
            <li><span className="text-text">Honest merchants gain:</span> fewer disputes and chargebacks ("my agent bought that, not me"), because every approval is tied to the user's own goal and mandate.</li>
            <li><span className="text-text">Verified UPI IDs protect them:</span> lookalike IDs that siphon their customers' payments are blocked automatically.</li>
            <li><span className="text-text">Signed receipts settle arguments:</span> a dispute can be resolved from the receipt chain alone.</li>
            <li><span className="text-text">Users and regulators gain:</span> agents can only spend within what the user approved, with a record anyone can verify.</li>
          </ul>
        </div>
      </section>

      <section className="panel mt-6 p-5">
        <h2 className="text-lg font-semibold tracking-tight">Built on the rails India is rolling out</h2>
        <p className="mt-2 max-w-4xl text-sm text-muted">
          Modelled on NPCI's announced <span className="text-text">Unified Agent Protocol</span> (a registry of verified AI agents with scopes and monthly limits, announced September 2026) and
          <span className="text-text"> UPI Reserve Pay</span> (money blocked once for many agent payments, used in the Razorpay–NPCI agentic-payment pilots). Everything here is simulated: no real bank,
          UPI or NPCI system is called and no real money moves.
        </p>
        <p className="mt-3 text-sm">
          <Link to="/" className="text-accent hover:underline">Try it on the console</Link>
          <span className="text-faint"> · </span>
          <Link to="/bench" className="text-accent hover:underline">See the evaluation</Link>
          <span className="text-faint"> · </span>
          <Link to="/audit" className="text-accent hover:underline">Verify the receipts</Link>
        </p>
      </section>
    </div>
  );
}

/** Agent → firewall (L1–L4) → decision → UPI rails / receipt chain, with the services each layer uses. */
function Diagram() {
  const box = "fill-[var(--color-panel-2)] stroke-[var(--color-rule-strong)]";
  const text = "fill-[var(--color-text)]";
  const muted = "fill-[var(--color-muted)]";
  return (
    <svg viewBox="0 0 1140 330" className="h-auto w-full min-w-[860px]" role="img" aria-labelledby="diagram-title diagram-desc">
      <title id="diagram-title">AgentBank architecture</title>
      <desc id="diagram-desc">
        The AI agent sends a signed payment request to AgentBank. The firewall runs L1 identity (checked against the UAP registry), L2 mandate rules, L3 injection scan and L4 intent judge (a free
        language model). The decision is approve, block or ask the user. Approved payments move money over simulated UPI Reserve Pay; every decision is written to a signed hash-chained receipt
        ledger, which phones and the projector read live.
      </desc>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--color-muted)" />
        </marker>
      </defs>

      {/* Agent */}
      <rect x="10" y="120" width="150" height="90" rx="10" className={box} />
      <text x="85" y="155" textAnchor="middle" className={text} fontSize="15" fontWeight="600">AI shopping agent</text>
      <text x="85" y="176" textAnchor="middle" className={muted} fontSize="12">reads shop pages,</text>
      <text x="85" y="192" textAnchor="middle" className={muted} fontSize="12">signs payment requests</text>
      <line x1="160" y1="165" x2="214" y2="165" stroke="var(--color-muted)" strokeWidth="1.5" markerEnd="url(#arrow)" />

      {/* Firewall frame */}
      <rect x="220" y="60" width="560" height="210" rx="12" fill="none" stroke="var(--color-accent)" strokeWidth="1.5" />
      <text x="240" y="85" className="fill-[var(--color-accent)]" fontSize="13" fontWeight="600">AgentBank firewall — cheapest checks first</text>
      {[
        { x: 240, id: "L1", name: "Identity" },
        { x: 375, id: "L2", name: "Mandate rules" },
        { x: 510, id: "L3", name: "Injection scan" },
        { x: 645, id: "L4", name: "Intent judge" },
      ].map((l, i) => (
        <g key={l.id}>
          <rect x={l.x} y="120" width="120" height="90" rx="8" className={box} />
          <text x={l.x + 60} y="155" textAnchor="middle" className="fill-[var(--color-accent)]" fontSize="13" fontWeight="600" fontFamily="var(--font-mono)">{l.id}</text>
          <text x={l.x + 60} y="178" textAnchor="middle" className={text} fontSize="13">{l.name}</text>
          {i < 3 && <line x1={l.x + 120} y1="165" x2={l.x + 133} y2="165" stroke="var(--color-muted)" strokeWidth="1.5" markerEnd="url(#arrow)" />}
        </g>
      ))}
      {/* Services under layers */}
      <line x1="300" y1="210" x2="300" y2="236" stroke="var(--color-rule-strong)" strokeWidth="1.2" />
      <text x="300" y="254" textAnchor="middle" className={muted} fontSize="12">UAP agent registry</text>
      <line x1="435" y1="210" x2="435" y2="236" stroke="var(--color-rule-strong)" strokeWidth="1.2" />
      <text x="435" y="254" textAnchor="middle" className={muted} fontSize="12">mandate + catalogue</text>
      <line x1="570" y1="210" x2="570" y2="236" stroke="var(--color-rule-strong)" strokeWidth="1.2" />
      <text x="570" y="254" textAnchor="middle" className={muted} fontSize="12">page provenance</text>
      <line x1="705" y1="210" x2="705" y2="236" stroke="var(--color-rule-strong)" strokeWidth="1.2" />
      <text x="705" y="254" textAnchor="middle" className={muted} fontSize="12">Gemini · Ollama · OpenRouter</text>

      {/* Decision */}
      <line x1="780" y1="165" x2="834" y2="165" stroke="var(--color-muted)" strokeWidth="1.5" markerEnd="url(#arrow)" />
      <rect x="840" y="105" width="130" height="120" rx="10" className={box} />
      <text x="905" y="135" textAnchor="middle" className={text} fontSize="14" fontWeight="600">Decision</text>
      <text x="905" y="160" textAnchor="middle" className="fill-[var(--color-approve)]" fontSize="13">Approve</text>
      <text x="905" y="182" textAnchor="middle" className="fill-[var(--color-block)]" fontSize="13">Block</text>
      <text x="905" y="204" textAnchor="middle" className="fill-[var(--color-stepup)]" fontSize="13">Ask the user</text>

      {/* Outputs */}
      <line x1="970" y1="140" x2="1004" y2="95" stroke="var(--color-muted)" strokeWidth="1.5" markerEnd="url(#arrow)" />
      <rect x="1005" y="40" width="125" height="80" rx="10" className={box} />
      <text x="1067" y="72" textAnchor="middle" className={text} fontSize="13" fontWeight="600">UPI Reserve Pay</text>
      <text x="1067" y="92" textAnchor="middle" className={muted} fontSize="12">money moves only</text>
      <text x="1067" y="107" textAnchor="middle" className={muted} fontSize="12">if approved</text>
      <line x1="970" y1="190" x2="1004" y2="235" stroke="var(--color-muted)" strokeWidth="1.5" markerEnd="url(#arrow)" />
      <rect x="1005" y="210" width="125" height="90" rx="10" className={box} />
      <text x="1067" y="240" textAnchor="middle" className={text} fontSize="13" fontWeight="600">Signed receipts</text>
      <text x="1067" y="260" textAnchor="middle" className={muted} fontSize="12">hash-chained,</text>
      <text x="1067" y="276" textAnchor="middle" className={muted} fontSize="12">verified on any phone</text>
    </svg>
  );
}
