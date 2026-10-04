// Shows which language model is behind L4 right now: provider · model · latency, and whether
// the last verdict came from the cache. Before the first run it shows the fallback chain.

import { Cpu } from "lucide-react";
import type { CheckResult } from "../core/types";
import type { Health } from "../lib/api";

export function LlmChip({ last, health }: { last: CheckResult | null; health: Health | null }) {
  const engine = last?.engine;
  const failed = last?.status === "error";
  return (
    <span className="inline-flex items-center gap-2 rounded-md border border-rule bg-panel-2 px-2.5 py-1 text-xs" title="Which AI model answered the intent check (L4)">
      <Cpu size={13} className="text-muted" aria-hidden="true" />
      <span className="text-muted">L4</span>
      {engine && !failed ? (
        <>
          <span className="mono">
            {engine.provider} · {engine.model.replace(/:free$/, "").split("/").pop()}
          </span>
          <span className={`size-1.5 rounded-full ${engine.cached ? "bg-muted" : "bg-approve"}`} aria-hidden="true" />
          <span className="mono text-muted">{engine.cached ? "cached" : `${Math.round(last!.latencyMs)} ms`}</span>
        </>
      ) : failed ? (
        <span className="text-stepup">no model answered</span>
      ) : (
        <span className="mono text-muted">{health ? health.llm.map((p) => p.provider).join(" → ") || "no models configured" : "…"}</span>
      )}
    </span>
  );
}
