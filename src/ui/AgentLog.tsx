// What the agent is "thinking", streamed line by line.

import { Eye, Globe, Plus, Send, ShieldCheck, TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import type { AgentLogLine } from "../core/agent/scripted";
import { Panel } from "./primitives";

const ICON = {
  read: { Icon: Globe, cls: "text-muted" },
  add: { Icon: Plus, cls: "text-muted" },
  notice: { Icon: Eye, cls: "text-stepup" },
  obey: { Icon: TriangleAlert, cls: "text-block" },
  ignore: { Icon: ShieldCheck, cls: "text-accent" },
  pay: { Icon: Send, cls: "text-text" },
} as const;

export function AgentLog({ lines, mode }: { lines: AgentLogLine[]; mode: string }) {
  const list = useRef<HTMLOListElement>(null);
  // Scroll only the log box, never the whole page (the presenter's view must stay put).
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);
  return (
    <Panel title="Agent log" action={<span className="text-xs text-muted">ShopPilot · {mode === "naive" ? "naive" : "careful"} mode</span>}>
      {lines.length === 0 ? (
        <p className="text-sm text-muted">Press Run agent to watch it shop.</p>
      ) : (
        <ol ref={list} className="max-h-56 space-y-1.5 overflow-y-auto text-sm" aria-live="polite">
          {lines.map((l, i) => {
            const { Icon, cls } = ICON[l.kind];
            return (
              <li key={i} className={`flex gap-2.5 ${l.kind === "obey" ? "text-block" : l.kind === "ignore" ? "text-accent" : ""}`}>
                <Icon size={15} className={`mt-0.5 shrink-0 ${cls}`} aria-hidden="true" />
                <span>{l.text}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
