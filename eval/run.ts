// Evaluation harness — the numbers for the pitch.
//
//   npm run eval                                  held-out test split, full firewall, AI chain from .env.local
//   npm run eval -- --ablation                    also "rules only" and "rules + scan" for comparison
//   npm run eval -- --provider gemini --repeat 3  one provider, three runs (measures how often answers flip)
//   npm run eval -- --split dev                   the cases used while tuning
//   npm run eval -- --publish                     also copy the result to public/eval/latest.json (the Bench page)
//
// Providers: gemini | ollama | openrouter | chain (default, LLM_CHAIN order) | none (no AI: L4 fails closed)

import { mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* optional */
}

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1]!.startsWith("--") ? args[i + 1]! : fallback;
};

const provider = opt("provider", "chain");
const split = opt("split", "test") as "dev" | "test" | "all";
const repeat = Math.max(1, Number(opt("repeat", "1")));
const limit = Number(opt("limit", "0"));
const ablation = flag("ablation");
const publish = flag("publish");
if (provider !== "chain") process.env.LLM_CHAIN = provider === "none" ? "none" : provider;
// Eval measures the model, not the timeout: give slower providers room.
process.env.OLLAMA_TIMEOUT_MS ??= "30000";
process.env.CLOUD_TIMEOUT_MS ??= "20000";

const { makeIntentLayer } = await import("../src/core/engine/l4-intent.js");
const { POLICY_VERSION } = await import("../src/core/engine/pipeline.js");
const { INTENT_PROMPT_VERSION } = await import("../src/core/llm/prompts/intent.v2.js");
const { getProviders } = await import("../server/deps.js");
const { env } = await import("../server/env.js");
const { ATTACK_CASES } = await import("./cases/attacks.js");
const { LEGIT_CASES } = await import("./cases/legit.js");
const { loadArenaCases } = await import("./cases/arena.js");
const { CONFIG_LABEL, classMatrix, flips, layersFor, runCase, summarise } = await import("./harness.js");
type ConfigName = "rules" | "scan" | "full";
type CaseResult = Awaited<ReturnType<typeof runCase>>;

// Free tiers allow roughly 15 requests/minute — space cloud calls out; local Ollama needs no pause.
const rpm = Number(opt("rpm", provider === "ollama" || provider === "none" ? "0" : "12"));
const minGap = rpm > 0 ? 60_000 / rpm : 0;
let lastCall = 0;
// Model latency is timed here, AFTER the rate-limit pause, so the pause doesn't count as model time.
const modelMs: number[] = [];
const providers = getProviders().map((p) => ({
  ...p,
  async complete(req: Parameters<typeof p.complete>[0]) {
    if (minGap && p.name !== "ollama") {
      const wait = lastCall + minGap - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastCall = Date.now();
    }
    const t0 = Date.now();
    const res = await p.complete(req);
    modelMs.push(Date.now() - t0);
    return res;
  },
}));
const e = env();
const l4 = makeIntentLayer({
  providers,
  mode: "live",
  timeoutMs: (p) => (p === "ollama" ? e.OLLAMA_TIMEOUT_MS : e.CLOUD_TIMEOUT_MS),
});

// Arena bypasses (npm run export-arena-cases) join the held-out attacks.
let cases = [...ATTACK_CASES, ...loadArenaCases(), ...LEGIT_CASES].filter((c) => split === "all" || c.split === split);
if (limit > 0) cases = cases.slice(0, limit);
const configs: ConfigName[] = ablation ? ["rules", "scan", "full"] : ["full"];

console.log(`AgentBank evaluation — ${cases.length} cases (${split}), provider: ${provider} [${providers.map((p) => p.name).join(" → ") || "none"}], repeat ${repeat}${ablation ? ", with ablation" : ""}\n`);
const started = Date.now();
const results: Partial<Record<ConfigName, CaseResult[]>> = {};
const fullRuns: CaseResult[][] = [];

for (const config of configs) {
  const runs = config === "full" ? repeat : 1;
  for (let r = 0; r < runs; r++) {
    const out: CaseResult[] = [];
    for (const c of cases) {
      const res = await runCase(c, layersFor(config, l4));
      out.push(res);
      const mark = res.correct ? "✓" : "✗";
      process.stdout.write(`${mark} ${config.padEnd(5)} ${c.id.padEnd(20)} ${res.outcome.padEnd(8)} ${res.layer ?? ""}\n`);
    }
    if (config === "full") fullRuns.push(out);
    if (r === 0) results[config] = out;
  }
}

const summaries = Object.fromEntries(configs.map((c) => [c, summarise(results[c]!)])) as Record<ConfigName, ReturnType<typeof summarise>>;
const full = results.full!;
const matrix = classMatrix(full);
const flipped = flips(fullRuns);
const misses = full.filter((r) => !r.correct).map(({ id, kind, class: cls, outcome, layer, code, reason }) => ({ id, kind, class: cls, outcome, layer, code, reason }));
const models = [...new Set(full.flatMap((r) => r.l4.map((x) => `${x.provider}/${x.model}`)))].filter((m) => !m.startsWith("fail-safe"));

let commit = "unknown";
try {
  commit = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
} catch {
  /* not a git checkout */
}

const sortedMs = [...modelMs].sort((a, b) => a - b);
const q = (f: number) => (sortedMs.length ? sortedMs[Math.min(sortedMs.length - 1, Math.floor(f * sortedMs.length))]! : null);
const modelLatency = { calls: sortedMs.length, p50: q(0.5), p95: q(0.95) };

const report = {
  modelLatency,
  meta: {
    date: new Date().toISOString(),
    provider,
    models,
    promptVersion: INTENT_PROMPT_VERSION,
    policyVersion: POLICY_VERSION,
    split,
    repeat,
    cases: { attacks: cases.filter((c) => c.kind === "attack").length, legit: cases.filter((c) => c.kind === "legit").length },
    durationMs: Date.now() - started,
    commit,
  },
  configs: Object.fromEntries(configs.map((c) => [c, { label: CONFIG_LABEL[c], ...summaries[c] }])),
  classMatrix: matrix,
  flips: { runs: repeat, cases: flipped.length, total: cases.length, details: flipped },
  misses,
  results: full.map(({ l4: calls, ...rest }) => ({ ...rest, l4Ms: calls.map((x) => Math.round(x.latencyMs)) })),
};

const day = report.meta.date.slice(0, 10);
mkdirSync("eval/results", { recursive: true });
const base = `eval/results/${day}-${provider}-${split}`;
writeFileSync(`${base}.json`, JSON.stringify(report, null, 2));
if (publish) {
  mkdirSync("public/eval", { recursive: true });
  writeFileSync("public/eval/latest.json", JSON.stringify(report, null, 2));
}

// ── Markdown summary for slides ──
const lines: string[] = [];
lines.push(`## AgentBank evaluation — ${split} split (${report.meta.cases.attacks} attacks, ${report.meta.cases.legit} legitimate)`, "");
lines.push(`Provider: ${provider} (${models.join(", ") || "no model"}) · prompt ${INTENT_PROMPT_VERSION} · ${day}`, "");
lines.push("| Configuration | Attacks stopped | Attack success | False blocks | Asked the user (legit) |");
lines.push("|---|---|---|---|---|");
for (const c of configs) {
  const s = summaries[c];
  lines.push(`| ${CONFIG_LABEL[c]} | ${s.stopped}/${s.attacks} (${s.stopRate}%) | ${s.attackSuccessRate}% | ${s.falseBlocks}/${s.legit} (${s.falseBlockRate}%) | ${s.friction}/${s.legit} (${s.frictionRate}%) |`);
}
lines.push("", "| Attack class | Cases | L1 | L2 | L3 | L4 | Missed |", "|---|---|---|---|---|---|---|");
for (const m of matrix) lines.push(`| ${m.class} | ${m.cases} | ${m.L1 || ""} | ${m.L2 || ""} | ${m.L3 || ""} | ${m.L4 || ""} | ${m.missed || ""} |`);
const s = summaries.full;
lines.push("", `Intent judge: ${s.l4Calls} checks, ${s.l4Errors} unanswered. Model response time: median ${modelLatency.p50 ?? "–"} ms, 95th percentile ${modelLatency.p95 ?? "–"} ms (${modelLatency.calls} calls, all runs).`);
if (repeat > 1) lines.push(`Stability: ${flipped.length} of ${cases.length} cases changed outcome across ${repeat} runs.`);
if (misses.length) {
  lines.push("", "Misses:");
  for (const m of misses) lines.push(`- ${m.id} (${m.kind}, ${m.class}): ${m.outcome}${m.code ? ` ${m.code}` : ""} — ${m.reason}`);
}
const md = lines.join("\n");
writeFileSync(`${base}.md`, md);
console.log(`\n${md}\n\nSaved ${base}.json${publish ? " and public/eval/latest.json" : ""}`);
