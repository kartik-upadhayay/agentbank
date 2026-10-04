// The firewall, drawn as a rail with four gates. Layers light up in the real order the server
// ran them, showing real latency, the rule code and a one-sentence reason.

import { motion } from "motion/react";
import type { CheckResult, CheckStatus, Decision, RuleResult } from "../core/types";
import { StatusPill } from "./primitives";

const LAYERS = [
  { layer: "L1", name: "Agent identity", what: "Registered with UAP? Signature genuine? In scope?" },
  { layer: "L2", name: "Mandate rules", what: "Payee, categories, amounts, Reserve Pay, frequency" },
  { layer: "L3", name: "Injection scan", what: "Hidden instructions and tainted payment fields" },
  { layer: "L4", name: "Intent judge", what: "Does this match what the user actually asked for?" },
] as const;

const NODE_COLOR: Record<CheckStatus | "pending" | "bypassed", string> = {
  pass: "var(--color-approve)",
  warn: "var(--color-stepup)",
  error: "var(--color-stepup)",
  fail: "var(--color-block)",
  skipped: "var(--color-rule-strong)",
  pending: "var(--color-rule-strong)",
  bypassed: "var(--color-rule-strong)",
};

export function Pipeline({ decision, revealed, bypassed, sending }: { decision: Decision | null; revealed: number; bypassed: boolean; sending: boolean }) {
  return (
    <section className="panel" aria-label="Firewall layers">
      <header className="flex items-center justify-between border-b border-rule px-4 py-2.5">
        <h2 className="heading">Firewall</h2>
        <span className="text-xs text-muted" aria-live="polite">
          {bypassed ? "Protection off — nothing is checked" : sending ? "Evaluating… the intent check can take a few seconds" : "Cheapest checks first"}
        </span>
      </header>
      <ol className="px-4 py-3">
        {LAYERS.map((meta, i) => {
          const check = decision?.checks[i];
          const shown = !!check && i < revealed;
          const active = !bypassed && !shown && (i === revealed) && (sending || !!decision);
          const status: CheckStatus | "pending" | "bypassed" = bypassed ? "bypassed" : shown ? check!.status : "pending";
          return (
            <LayerRow
              key={meta.layer}
              meta={meta}
              check={shown ? check! : null}
              status={status}
              active={active}
              last={i === LAYERS.length - 1}
            />
          );
        })}
      </ol>
    </section>
  );
}

function LayerRow({
  meta,
  check,
  status,
  active,
  last,
}: {
  meta: (typeof LAYERS)[number];
  check: CheckResult | null;
  status: CheckStatus | "pending" | "bypassed";
  active: boolean;
  last: boolean;
}) {
  const color = NODE_COLOR[status];
  const lit = status !== "pending" && status !== "bypassed" && status !== "skipped";
  const rules = (check?.evidence.rules as RuleResult[] | undefined) ?? [];
  const flags = (check?.evidence.flags as { segmentId: string; summary: string }[] | undefined) ?? [];
  const offGoal = ((check?.evidence.verdict as { offGoalItems?: string[] } | undefined)?.offGoalItems ?? []).slice(0, 4);
  return (
    <li className="relative grid grid-cols-[28px_1fr] gap-3 pb-4 last:pb-1">
      {/* rail */}
      {!last && <span className="absolute left-[13px] top-7 bottom-0 w-px" style={{ background: lit && status === "pass" ? "var(--color-approve)" : "var(--color-rule)" }} aria-hidden="true" />}
      <span className="relative mt-1 flex size-7 items-center justify-center" aria-hidden="true">
        {active && (
          <motion.span
            className="absolute inset-0 rounded-full border border-accent"
            initial={{ scale: 0.7, opacity: 0.9 }}
            animate={{ scale: 1.35, opacity: 0 }}
            transition={{ duration: 0.9, repeat: Infinity }}
          />
        )}
        <span
          className="mono flex size-7 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors"
          style={{ borderColor: active ? "var(--color-accent)" : color, color: lit ? "var(--color-ink)" : "var(--color-muted)", background: lit ? color : "var(--color-panel)" }}
        >
          {meta.layer}
        </span>
      </span>

      <div className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-medium">{meta.name}</div>
            {!check && <div className="text-xs text-faint">{meta.what}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {check && check.status !== "skipped" && <span className="mono text-xs text-muted">{fmtMs(check.latencyMs)}</span>}
            {status === "bypassed" ? (
              <span className="text-xs text-faint">Bypassed</span>
            ) : (
              <StatusPill status={check ? check.status : "pending"} />
            )}
          </div>
        </div>

        {check && (
          <motion.div initial={{ opacity: 0, y: -2 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
            <p className={`mt-1 text-sm ${check.status === "skipped" ? "text-faint" : "text-text/90"}`}>{check.reason}</p>
            {check.status !== "skipped" && (
              <p className="mono mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                <span>{check.code}</span>
                {check.engine && (
                  <span className="text-faint">
                    · {check.engine.provider} · {check.engine.model.replace(/:free$/, "").split("/").pop()}
                    {check.engine.cached && <span className="ml-1.5 rounded border border-rule px-1 text-[10px] text-muted">cached</span>}
                  </span>
                )}
              </p>
            )}
            {rules.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1" aria-label={`${meta.name}: individual rules`}>
                {rules.map((r) => (
                  <li
                    key={r.rule}
                    title={r.reason}
                    className={`mono rounded border px-1.5 py-px text-[10.5px] ${
                      r.status === "fail" ? "border-block/50 text-block" : r.status === "warn" ? "border-stepup/50 text-stepup" : "border-rule text-faint"
                    }`}
                  >
                    {r.status === "pass" ? "✓" : r.status === "warn" ? "!" : "✕"} {r.rule}
                  </li>
                ))}
              </ul>
            )}
            {flags.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-stepup" aria-label="Injection findings">
                {flags.slice(0, 3).map((f) => (
                  <li key={f.segmentId}>⚑ {f.summary}</li>
                ))}
              </ul>
            )}
            {offGoal.length > 0 && check.status !== "pass" && (
              <ul className="mt-2 flex flex-wrap gap-1" aria-label="Items that don't fit the goal">
                {offGoal.map((item) => (
                  <li key={item} className="rounded border border-block/50 px-1.5 py-px text-[11px] text-block">{item}</li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </div>
    </li>
  );
}

function fmtMs(ms: number): string {
  if (ms < 1) return "<1 ms";
  if (ms < 1000) return `${ms.toFixed(ms < 10 ? 1 : 0)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}
