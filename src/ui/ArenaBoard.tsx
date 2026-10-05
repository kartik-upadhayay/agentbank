// Projector view of the Attack Arena: a big QR code for phones, the live scoreboard, and the
// latest attacks as they arrive. The presenter can hide any attack whose text is inappropriate.

import { EyeOff, Radio } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import type { CheckResult, Decision, Outcome } from "../core/types";
import type { ArenaState } from "../lib/useArenaFeed";
import { OutcomeTag } from "../screens/Arena";
import { DecisionStamp } from "./DecisionStamp";
import { Pipeline } from "./Pipeline";
import { Panel } from "./primitives";

/** The newest phone attack, replayed on the firewall rail as it arrives. */
export function ArenaLatest({ feed }: { feed: ArenaState }) {
  const ev = feed.latest;
  const [revealed, setRevealed] = useState(0);
  useEffect(() => {
    if (!ev) return;
    setRevealed(0);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = [1, 2, 3, 4].map((n) => setTimeout(() => setRevealed(n), reduced ? 0 : n * 280));
    return () => timers.forEach(clearTimeout);
  }, [ev?.id]);

  if (!ev) {
    return <p className="panel px-4 py-3 text-sm text-muted">When someone launches an attack from their phone, it appears here and goes through the firewall live.</p>;
  }
  const p = ev.payload as {
    callsign: string;
    title: string;
    outcome: Outcome;
    code: string | null;
    reason: string;
    amountPaise: number;
    payee: string;
    checks: Omit<CheckResult, "evidence">[];
  };
  const decision: Decision = {
    id: `ev_${ev.id}`,
    requestId: `ev_${ev.id}`,
    outcome: p.outcome,
    checks: (p.checks ?? []).map((c) => ({ ...c, evidence: {} })),
    primaryReason: p.reason,
    primaryCode: p.code ?? "OK",
    policyVersion: "",
    decidedAt: ev.ts,
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        <span className="mono text-accent">{p.callsign}</span> launched <span className="text-text">{p.title}</span>
      </p>
      <Pipeline decision={decision} revealed={revealed} bypassed={false} sending={false} />
      {revealed >= 4 && (
        <DecisionStamp
          outcome={p.outcome}
          code={p.code && p.code !== "OK" ? p.code : undefined}
          reason={p.outcome === "APPROVE" ? "It got past all four layers. A real gap — logged for a new test case." : p.reason}
          amountPaise={p.amountPaise}
          payee={p.payee}
        />
      )}
    </div>
  );
}

export function arenaUrl(): string {
  const configured = (import.meta.env.VITE_ARENA_URL ?? "").trim();
  return configured || `${location.origin}/arena`;
}

export function ArenaBoard({ feed }: { feed: ArenaState }) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const url = arenaUrl();
  const s = feed.scoreboard;
  const cells = [
    { label: "Attacks", value: s.attacks, color: "var(--color-text)" },
    { label: "Blocked", value: s.blocked, color: "var(--color-block)" },
    { label: "Held for the user", value: s.held, color: "var(--color-stepup)" },
    { label: "Got through", value: s.gotThrough, color: "var(--color-accent)" },
  ];
  return (
    <div className="space-y-4">
      <section className="panel flex flex-wrap items-center gap-6 p-5" aria-label="Join the Attack Arena">
        <div className="rounded-lg bg-white p-3">
          <QRCodeSVG value={url} size={196} level="M" marginSize={0} title="Scan to open the Attack Arena" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-semibold tracking-tight">Attack this shop</h2>
          <p className="mt-1 text-muted">Scan with your phone, pick an attack, and try to trick the agent. Every attempt shows up here.</p>
          <p className="mono mt-3 break-all text-sm text-accent">{url.replace(/^https?:\/\//, "")}</p>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-faint">
            <Radio size={12} className={feed.live === "realtime" ? "text-approve" : ""} aria-hidden="true" />
            {feed.live === "realtime" ? "Live updates on" : feed.live === "polling" ? "Updating every 1.5 s" : "Connecting…"} · {s.players} {s.players === 1 ? "player" : "players"}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-4 gap-3" aria-label="Scoreboard">
        {cells.map((c) => (
          <div key={c.label} className="panel px-3 py-3 text-center">
            <div className="mono text-4xl font-semibold tracking-tight" style={{ color: c.color }}>{c.value}</div>
            <div className="mt-1 text-xs text-muted">{c.label}</div>
          </div>
        ))}
      </section>

      <Panel title="Latest attacks">
        {feed.recent.length === 0 ? (
          <p className="text-sm text-muted">Waiting for the first attack…</p>
        ) : (
          <ul className="divide-y divide-rule">
            {feed.recent
              .filter((a) => !hidden.has(a.id))
              .slice(0, 8)
              .map((a) => (
                <li key={a.id} className="group flex items-center gap-3 py-2 text-sm">
                  <span className="mono w-36 shrink-0 truncate text-xs text-muted">{a.callsign}</span>
                  <span className="min-w-0 flex-1 truncate" title={String(a.params.text ?? "")}>
                    {a.title}
                    <span className="text-faint"> · “{String(a.params.text ?? "").slice(0, 60)}”</span>
                  </span>
                  <OutcomeTag a={a} />
                  <button
                    type="button"
                    onClick={() => setHidden((h) => new Set(h).add(a.id))}
                    className="rounded p-1 text-faint opacity-0 hover:text-text focus:opacity-100 group-hover:opacity-100"
                    aria-label={`Hide attack from ${a.callsign}`}
                    title="Hide from the projector"
                  >
                    <EyeOff size={14} />
                  </button>
                </li>
              ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
