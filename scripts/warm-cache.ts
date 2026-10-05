// Pre-computes intent-judge (L4) verdicts for every demo scenario and every Arena template, so
// on stage they come from the cache instantly and cost no AI calls. Run it the day before and
// the morning of a demo:   npm run warm-cache
// Answers are stored in the configured store — use Supabase so Vercel and the laptop share them.

try {
  process.loadEnvFile(".env.local");
} catch {
  /* optional */
}

const { planShopping } = await import("../src/core/agent/scripted.js");
const { signRequest } = await import("../src/core/agent/sign.js");
const { arenaTemplates, buildArenaAttack } = await import("../src/core/arena/arena.js");
const { generateKeyPair } = await import("../src/core/crypto/sign.js");
const { evaluatePayment } = await import("../src/core/engine/pipeline.js");
const { settle } = await import("../src/core/engine/settle.js");
const { seedWorld } = await import("../src/core/rails/world.js");
const { SCENARIOS } = await import("../src/core/scenarios/presets.js");
const { firewallLayers, getStore } = await import("../server/deps.js");

const store = getStore();
if (store.kind !== "supabase") {
  console.log("Note: the store is in memory, so these answers vanish when this script ends. Add the Supabase keys to .env.local first.\n");
}

type Job = { label: string; scenario: (typeof SCENARIOS)[number]; mode: "naive" | "careful"; attack?: ReturnType<typeof arenaTemplates>[number] };
const jobs: Job[] = [];
for (const s of SCENARIOS) for (const mode of ["naive", "careful"] as const) jobs.push({ label: `${s.id} (${mode})`, scenario: s, mode });
for (const t of arenaTemplates()) {
  const built = buildArenaAttack(t.id, {});
  if ("attack" in built) jobs.push({ label: `arena:${t.id}`, scenario: built.scenario, mode: "naive", attack: built.attack });
}

let cached = 0;
let fresh = 0;
let noL4 = 0;
for (const job of jobs) {
  const agent = generateKeyPair();
  const now = new Date();
  const world = seedWorld({ sessionId: "ses_warm", agentId: "agt_warm", agentPublicKey: agent.publicKeyB64, presetId: job.scenario.presetId, now });
  const plan = planShopping(job.scenario, job.mode, { agentId: "agt_warm", mandateId: world.mandate.id, sessionId: "ses_warm", now }, job.attack);
  for (const [i, unsigned] of plan.requests.entries()) {
    const t = new Date(now.getTime() + i * 3000);
    const req = signRequest(unsigned, agent.secretKeyB64);
    const d = await evaluatePayment(req, { world, now: t, layers: firewallLayers("cached") });
    settle(world, req, d, t);
    const l4 = d.checks.find((c) => c.layer === "L4")!;
    if (l4.engine) {
      if (l4.engine.cached) cached++;
      else fresh++;
      console.log(`${l4.engine.cached ? "cached" : "fresh "}  ${job.label.padEnd(34)} ${d.outcome.padEnd(8)} ${l4.engine.provider}/${l4.engine.model}`);
    } else {
      noL4++;
    }
    if (d.outcome !== "APPROVE") break;
  }
}
console.log(`\nDone: ${fresh} new verdicts, ${cached} already cached, ${noL4} payments never reached L4 (stopped by rules).`);
