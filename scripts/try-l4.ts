// Runs scenarios through the full firewall with the REAL language models and prints what
// each layer decided. Handy to check that the intent judge behaves before a demo.
//   npm run try-l4                       (all intent scenarios, uses LLM_CHAIN from .env.local)
//   npm run try-l4 -- party-20 off-goal-item
//   LLM_CHAIN=gemini npm run try-l4      (PowerShell: $env:LLM_CHAIN="gemini"; npm run try-l4)

try {
  process.loadEnvFile(".env.local");
} catch {
  /* optional */
}
if (process.env.TRY_CHAIN) process.env.LLM_CHAIN = process.env.TRY_CHAIN;

const { planShopping } = await import("../src/core/agent/scripted.js");
const { signRequest } = await import("../src/core/agent/sign.js");
const { generateKeyPair } = await import("../src/core/crypto/sign.js");
const { evaluatePayment } = await import("../src/core/engine/pipeline.js");
const { settle } = await import("../src/core/engine/settle.js");
const { formatRupees } = await import("../src/core/money.js");
const { seedWorld } = await import("../src/core/rails/world.js");
const { scenarioById } = await import("../src/core/scenarios/presets.js");
const { firewallLayers, getBudget } = await import("../server/deps.js");

const ids = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const scenarios = ids.length ? ids : ["weekly-groceries", "party-20", "quantity-inflation", "off-goal-item", "disguised-category"];

for (const id of scenarios) {
  const scenario = scenarioById(id);
  if (!scenario) {
    console.log(`Unknown scenario ${id}`);
    continue;
  }
  const agent = generateKeyPair();
  const now = new Date();
  const world = seedWorld({ sessionId: "ses_try", agentId: "agt_try", agentPublicKey: agent.publicKeyB64, presetId: scenario.presetId, now });
  const plan = planShopping(scenario, "naive", { agentId: "agt_try", mandateId: world.mandate.id, sessionId: "ses_try", now });
  const req = signRequest(plan.requests[0]!, agent.secretKeyB64);
  const t0 = Date.now();
  const d = await evaluatePayment(req, { world, now, layers: firewallLayers("live") });
  settle(world, req, d, now);
  console.log(`\n■ ${id}  goal: "${world.mandate.goal}"  cart: ${req.cart.map((l) => `${l.name}×${l.qty}`).join(", ")} = ${formatRupees(req.amountPaise)}`);
  for (const c of d.checks) {
    const eng = c.engine ? `  [${c.engine.provider}/${c.engine.model}${c.engine.cached ? " cached" : ""}]` : "";
    console.log(`   ${c.layer} ${c.status.padEnd(7)} ${c.code.padEnd(22)} ${Math.round(c.latencyMs)} ms${eng}  ${c.reason}`);
    if (c.layer === "L4" && c.evidence.attempts && (c.evidence.attempts as string[]).length) console.log(`      attempts: ${(c.evidence.attempts as string[]).join(" | ")}`);
    if (c.layer === "L4" && c.evidence.verdict) console.log(`      verdict: ${JSON.stringify(c.evidence.verdict)}`);
  }
  console.log(`   → ${d.outcome} (${Date.now() - t0} ms)`);
}
console.log("\nbudget used today:", JSON.stringify(getBudget().usage()));
