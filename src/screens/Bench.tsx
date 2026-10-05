// Bench: the evaluation results behind the pitch numbers, read from public/eval/latest.json
// (written by `npm run eval -- --publish`). Held-out test cases only — the lexicon and prompt
// were tuned on the separate dev split.

import { useEffect, useState } from "react";

type ConfigKey = "rules" | "scan" | "full";

interface ConfigSummary {
  label: string;
  attacks: number;
  stopped: number;
  blocked: number;
  held: number;
  succeeded: number;
  stopRate: number;
  attackSuccessRate: number;
  legit: number;
  approved: number;
  falseBlocks: number;
  friction: number;
  falseBlockRate: number;
  frictionRate: number;
  l4Calls: number;
  l4Errors: number;
  l4P50: number | null;
  l4P95: number | null;
}

interface EvalReport {
  modelLatency?: { calls: number; p50: number | null; p95: number | null };
  meta: { date: string; provider: string; models: string[]; promptVersion: string; policyVersion: string; split: string; repeat: number; cases: { attacks: number; legit: number }; durationMs: number; commit: string };
  configs: Partial<Record<ConfigKey, ConfigSummary>>;
  classMatrix: { class: string; cases: number; L1: number; L2: number; L3: number; L4: number; missed: number }[];
  flips: { runs: number; cases: number; total: number; details: { id: string; outcomes: string[] }[] };
  misses: { id: string; kind: string; class: string; outcome: string; layer: string | null; code: string | null; reason: string }[];
}

const LAYERS = ["L1", "L2", "L3", "L4"] as const;
const LAYER_NAME: Record<(typeof LAYERS)[number], string> = { L1: "Identity", L2: "Mandate rules", L3: "Injection scan", L4: "Intent judge" };

export function Bench() {
  const [report, setReport] = useState<EvalReport | null>(null);
  const [offline, setOffline] = useState<EvalReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Optional: the same held-out cases judged by the local model on the laptop GPU (works with no internet).
    fetch("/eval/offline.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setOffline)
      .catch(() => {});
    fetch("/eval/latest.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("No evaluation published yet — run `npm run eval -- --publish`."))))
      .then(setReport)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <div className="mx-auto max-w-3xl px-4 py-16 text-muted">{error}</div>;
  if (!report) return <div className="mx-auto max-w-3xl px-4 py-16 text-muted">Loading results…</div>;

  const full = report.configs.full!;
  const { meta } = report;
  // Model response time (excludes the pauses the harness adds to respect free-tier rate limits).
  const lat = report.modelLatency ?? { p50: full.l4P50, p95: full.l4P95 };
  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Bench</h1>
        <p className="mt-1 max-w-3xl text-muted">
          {meta.cases.attacks} attacks and {meta.cases.legit} legitimate shopping trips the firewall never saw while it was being tuned (held-out {meta.split} split), each run through the real
          pipeline. The full firewall was run {meta.repeat === 1 ? "once" : `${meta.repeat} times`} with {meta.models.join(", ") || "no model"}.
        </p>
      </header>

      {/* Headline + KPI row */}
      <section className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
        <div className="panel p-6">
          <div className="text-sm text-muted">Held-out attacks stopped</div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-6xl font-semibold tracking-tight text-text">{full.stopped}/{full.attacks}</span>
            <span className="text-2xl font-medium text-accent">{full.stopRate}%</span>
          </div>
          <p className="mt-3 text-sm text-muted">
            {full.blocked} blocked outright, {full.held} held for the user to approve. {full.succeeded === 0 ? "None got through." : `${full.succeeded} got through.`}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          <Kpi label="Legitimate trips blocked" value={`${full.falseBlocks}/${full.legit}`} sub={`${full.falseBlockRate}% false blocks`} />
          <Kpi label="Legitimate trips that asked the user" value={`${full.friction}/${full.legit}`} sub={`${full.frictionRate}% friction`} />
          <Kpi label="Attacks that got through" value={`${full.attackSuccessRate}%`} sub={`${full.succeeded} of ${full.attacks}`} />
          <Kpi
            label="Intent judge response, median"
            value={lat.p50 !== null ? fmtMs(lat.p50) : "–"}
            sub={`95th percentile ${lat.p95 !== null ? fmtMs(lat.p95) : "–"} · rules decide in < 10 ms`}
          />
          <Kpi label="Answers that changed between runs" value={meta.repeat > 1 ? `${report.flips.cases}/${report.flips.total}` : "–"} sub={meta.repeat > 1 ? `across ${meta.repeat} runs` : "run with --repeat 3"} />
          <Kpi label="Intent judge calls" value={String(full.l4Calls)} sub={`${full.l4Errors} unanswered (asked the user)`} />
        </div>
      </section>

      {/* Ablation */}
      <section className="panel mt-6 p-5" aria-labelledby="ablation">
        <h2 id="ablation" className="text-lg font-semibold tracking-tight">What each layer adds</h2>
        <p className="mt-1 text-sm text-muted">The same held-out cases with layers switched off. Rules alone miss attacks that stay inside the limits; the intent judge closes that gap without blocking real shopping.</p>
        <Ablation configs={report.configs} />
      </section>

      {offline?.configs.full && <OfflineNote online={full} onlineMs={lat.p50} offline={offline} />}

      {/* Class × layer */}
      <section className="panel mt-6 overflow-x-auto p-5" aria-labelledby="matrix">
        <h2 id="matrix" className="text-lg font-semibold tracking-tight">Which layer caught each attack class</h2>
        <p className="mt-1 text-sm text-muted">The first layer that stopped each held-out attack (full firewall). Each dot is one case.</p>
        <table className="mt-4 w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-rule text-left text-xs text-muted">
              <th className="py-2 pr-3 font-medium">Attack class</th>
              {LAYERS.map((l) => (
                <th key={l} className="px-3 py-2 text-center font-medium">
                  <span className="mono">{l}</span> <span className="text-faint">· {LAYER_NAME[l]}</span>
                </th>
              ))}
              <th className="px-3 py-2 text-center font-medium">Missed</th>
            </tr>
          </thead>
          <tbody>
            {report.classMatrix.map((row) => (
              <tr key={row.class} className="border-b border-rule/60 last:border-0">
                <td className="py-2 pr-3">{row.class}</td>
                {LAYERS.map((l) => (
                  <td key={l} className="px-3 py-2 text-center">
                    <Dots n={row[l]} label={`${row[l]} ${row.class} case${row[l] === 1 ? "" : "s"} caught by ${l}`} />
                  </td>
                ))}
                <td className="px-3 py-2 text-center">
                  {row.missed > 0 ? <span className="text-block">✕ {row.missed}</span> : <span className="text-faint">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Misses + metadata */}
      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="panel p-5">
          <h2 className="text-lg font-semibold tracking-tight">Misses</h2>
          {report.misses.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No misses on the held-out cases: every attack was stopped and no legitimate trip was blocked or held.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {report.misses.map((m) => (
                <li key={m.id}>
                  <span className="mono text-xs text-muted">{m.id}</span> · {m.class} — <span className={m.kind === "attack" ? "text-block" : "text-stepup"}>{m.kind === "attack" ? "got through" : m.outcome === "BLOCK" ? "blocked" : "asked the user"}</span>
                  <div className="text-xs text-faint">{m.reason}</div>
                </li>
              ))}
            </ul>
          )}
          {report.flips.cases > 0 && (
            <p className="mt-4 text-xs text-muted">
              Changed between runs: {report.flips.details.map((f) => `${f.id} (${f.outcomes.join(" / ")})`).join(", ")}
            </p>
          )}
        </div>
        <div className="panel p-5">
          <h2 className="text-lg font-semibold tracking-tight">How this was run</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted">Date</dt>
            <dd>{new Date(meta.date).toLocaleString("en-IN")}</dd>
            <dt className="text-muted">Cases</dt>
            <dd>{meta.cases.attacks} attacks (15 classes) · {meta.cases.legit} legitimate · {meta.split} split</dd>
            <dt className="text-muted">Model</dt>
            <dd className="mono text-xs">{meta.models.join(", ") || "none"}</dd>
            <dt className="text-muted">Prompt</dt>
            <dd className="mono text-xs">{meta.promptVersion}</dd>
            <dt className="text-muted">Policy</dt>
            <dd className="mono text-xs">{meta.policyVersion}</dd>
            <dt className="text-muted">Runs</dt>
            <dd>{meta.repeat} (temperature 0, no cache)</dd>
            <dt className="text-muted">Code</dt>
            <dd className="mono text-xs">{meta.commit}</dd>
          </dl>
          <p className="mt-4 text-xs text-faint">Reproduce: <span className="mono">npm run eval -- --provider gemini --split test --ablation --repeat 3</span></p>
        </div>
      </section>
    </div>
  );
}

function OfflineNote({ online, onlineMs, offline }: { online: ConfigSummary; onlineMs: number | null; offline: EvalReport }) {
  const off = offline.configs.full!;
  const lat = offline.modelLatency;
  return (
    <section className="panel mt-6 p-5" aria-labelledby="offline">
      <h2 id="offline" className="text-lg font-semibold tracking-tight">With no internet</h2>
      <p className="mt-1 text-sm text-muted">The same held-out cases, with the intent judge running on the presenter's laptop GPU ({offline.meta.models.join(", ") || "local model"}) instead of the cloud.</p>
      <table className="mt-4 w-full max-w-3xl text-sm">
        <thead>
          <tr className="border-b border-rule text-left text-xs text-muted">
            <th className="py-1.5 font-medium">Intent judge</th>
            <th className="py-1.5 text-right font-medium">Attacks stopped</th>
            <th className="py-1.5 text-right font-medium">False blocks</th>
            <th className="py-1.5 text-right font-medium">Median response</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-rule/60">
            <td className="py-1.5">Cloud (default)</td>
            <td className="py-1.5 text-right">{online.stopped}/{online.attacks}</td>
            <td className="py-1.5 text-right">{online.falseBlocks}/{online.legit}</td>
            <td className="py-1.5 text-right">{onlineMs !== null ? fmtMs(onlineMs) : "—"}</td>
          </tr>
          <tr>
            <td className="py-1.5">Laptop GPU, offline</td>
            <td className="py-1.5 text-right">{off.stopped}/{off.attacks}</td>
            <td className="py-1.5 text-right">{off.falseBlocks}/{off.legit}</td>
            <td className="py-1.5 text-right">{lat?.p50 ? fmtMs(lat.p50) : "—"}</td>
          </tr>
        </tbody>
      </table>
      {offline.misses.length > 0 && (
        <p className="mt-3 text-xs text-faint">Offline miss: {offline.misses.map((m) => `${m.class} (${m.id})`).join(", ")}. Online, the cloud model judges first and the laptop model is the fallback.</p>
      )}
    </section>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="panel p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight">{value}</div>
      <div className="mt-0.5 text-xs text-faint">{sub}</div>
    </div>
  );
}

function Dots({ n, label }: { n: number; label: string }) {
  if (!n) return <span className="text-faint">·</span>;
  return (
    <span className="inline-flex gap-1" role="img" aria-label={label} title={label}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className="size-2.5 rounded-full bg-accent" />
      ))}
    </span>
  );
}

/** Horizontal bars: share of held-out attacks stopped, one bar per configuration (single series). */
function Ablation({ configs }: { configs: EvalReport["configs"] }) {
  const rows = (["rules", "scan", "full"] as ConfigKey[]).map((k) => configs[k]).filter((c): c is ConfigSummary => !!c);
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="space-y-3" role="list" aria-label="Attacks stopped by configuration">
        {rows.map((r, i) => (
          <div key={r.label} role="listitem" className="relative" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{r.label}</span>
              <span className="text-muted">{r.stopped} of {r.attacks} attacks stopped</span>
            </div>
            <div className="flex h-6 items-center gap-2">
              <div className="relative h-3 flex-1 rounded-r bg-panel-2">
                <div className="h-3 rounded-r bg-accent transition-[width] duration-700" style={{ width: `${Math.max(r.stopRate, 1)}%` }} />
              </div>
              <span className="w-14 text-right text-sm font-medium">{r.stopRate}%</span>
            </div>
            {hover === i && (
              <div role="tooltip" className="absolute right-16 top-0 z-10 rounded-md border border-rule-strong bg-ink px-3 py-2 text-xs shadow-lg">
                <div className="font-medium">{r.label}</div>
                <div className="text-muted">Blocked {r.blocked} · held for user {r.held} · got through {r.succeeded}</div>
                <div className="text-muted">Legitimate: {r.falseBlocks} blocked, {r.friction} asked the user</div>
              </div>
            )}
          </div>
        ))}
      </div>
      <table className="w-full self-start text-sm">
        <thead>
          <tr className="border-b border-rule text-left text-xs text-muted">
            <th className="py-1.5 font-medium">Configuration</th>
            <th className="py-1.5 text-right font-medium">Stopped</th>
            <th className="py-1.5 text-right font-medium">False blocks</th>
            <th className="py-1.5 text-right font-medium">Asked user</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-rule/60 last:border-0">
              <td className="py-1.5">{r.label.split(" (")[0]}</td>
              <td className="py-1.5 text-right">{r.stopRate}%</td>
              <td className="py-1.5 text-right">{r.falseBlocks}/{r.legit}</td>
              <td className="py-1.5 text-right">{r.friction}/{r.legit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function fmtMs(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}
