// Presenter console (designed for a 1920×1080 projector; stacks on small screens).
//   left:   what the user allowed — mandate, Reserve Pay, agent registration, money moved
//   centre: pick a scenario, run the agent, watch it read the shop page (X-ray shows attacks)
//   right:  the firewall deciding, the verdict, and the bank's signed receipt

import { Play, RotateCcw, ShieldCheck, ShieldOff } from "lucide-react";
import { useState } from "react";
import { formatRupees } from "../core/money";
import { SCENARIOS } from "../core/scenarios/presets";
import { useConsole, type ConsoleState, type PaymentStep } from "../lib/useConsole";
import { AgentLog } from "../ui/AgentLog";
import { DecisionStamp } from "../ui/DecisionStamp";
import { Pipeline } from "../ui/Pipeline";
import { MonoId, Segmented, Toggle } from "../ui/primitives";
import { ReceiptCard } from "../ui/ReceiptCard";
import { AgentCard, LedgerCard, MandateCard, ReserveGauge } from "../ui/SessionPanels";
import { ShopPage } from "../ui/ShopPage";

export function Console() {
  const c = useConsole();
  const [picked, setPicked] = useState<number | null>(null);
  const stepIndex = picked !== null && picked < c.steps.length ? picked : c.steps.length - 1;
  const step = c.steps[stepIndex];
  const running = c.runState === "running";

  return (
    <div className="mx-auto grid max-w-[1920px] gap-4 p-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1.25fr)_minmax(0,1fr)]">
      {/* ── Left ─────────────────────────────── */}
      <aside className="space-y-4 max-xl:order-last lg:max-xl:col-span-2 lg:max-xl:grid lg:max-xl:grid-cols-2 lg:max-xl:gap-4 lg:max-xl:space-y-0">
        {c.session ? (
          <>
            <MandateCard s={c.session} />
            <ReserveGauge s={c.session} />
            <AgentCard s={c.session} />
            <LedgerCard s={c.session} intendedPayee={c.plan?.intended.payeeVpa} />
          </>
        ) : (
          <div className="panel p-4 text-sm text-muted">{c.error ? c.error : "Opening a session with the bank…"}</div>
        )}
      </aside>

      {/* ── Centre ───────────────────────────── */}
      <div className="min-w-0 space-y-4">
        <Controls c={c} running={running} onRun={() => { setPicked(null); void c.run(); }} />
        {c.error && c.session && <p role="alert" className="rounded-md border border-block/40 bg-block/10 px-3 py-2 text-sm text-block">{c.error}</p>}
        {c.plan && <ShopPage page={c.plan.page} xray={c.xray} onXray={c.setXray} />}
        <AgentLog lines={c.log} mode={c.mode} />
      </div>

      {/* ── Right ────────────────────────────── */}
      <div className="min-w-0 space-y-4">
        {c.steps.length > 1 && (
          <div className="flex items-center gap-2 text-sm" role="tablist" aria-label="Payments in this run">
            <span className="text-muted">Payments</span>
            {c.steps.map((st, i) => (
              <button
                key={st.request.id}
                role="tab"
                aria-selected={i === stepIndex}
                onClick={() => setPicked(i)}
                className={`mono rounded-md border px-2.5 py-0.5 text-xs ${i === stepIndex ? "border-accent text-text" : "border-rule text-muted hover:text-text"}`}
              >
                {i + 1} · {formatRupees(st.request.amountPaise)}
              </button>
            ))}
          </div>
        )}
        <Pipeline
          decision={step?.decision ?? null}
          revealed={step?.revealed ?? 0}
          bypassed={step ? step.decision === null && step.status !== "sending" : c.firewall === "off"}
          sending={step?.status === "sending"}
        />
        {step && step.status === "done" && <Verdict step={step} c={c} />}
        {!step && (
          <p className="panel px-4 py-3 text-sm text-muted">
            Run the agent. Every payment it tries to make comes here first, and money moves only if the firewall approves.
          </p>
        )}
        {step?.receipt && step.status === "done" && <ReceiptCard receipt={step.receipt} verified={step.verified} />}
      </div>
    </div>
  );
}

function Controls({ c, running, onRun }: { c: ConsoleState; running: boolean; onRun: () => void }) {
  const legit = SCENARIOS.filter((s) => s.kind === "legit");
  const attacks = SCENARIOS.filter((s) => s.kind === "attack");
  const current = SCENARIOS.find((s) => s.id === c.scenarioId);
  return (
    <section className="panel p-4" aria-label="Scenario controls">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <ScenarioGroup label="Normal shopping" items={legit} c={c} disabled={running} />
        <ScenarioGroup label="Attacks hidden in the shop" items={attacks} c={c} disabled={running} danger />
      </div>
      {current && <p className="mt-3 text-sm text-muted">{current.blurb}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-rule pt-4">
        <Segmented
          label="Agent behaviour"
          value={c.mode}
          onChange={c.setMode}
          disabled={running}
          options={[
            { value: "naive", label: "Naive agent" },
            { value: "careful", label: "Careful agent" },
          ]}
        />
        <Toggle
          checked={c.firewall === "on"}
          onChange={(on) => c.setFirewall(on ? "on" : "off")}
          disabled={running}
          label={
            c.firewall === "on" ? (
              <span className="flex items-center gap-1.5"><ShieldCheck size={15} className="text-accent" /> AgentBank on</span>
            ) : (
              <span className="flex items-center gap-1.5 text-block"><ShieldOff size={15} /> Without AgentBank</span>
            )
          }
        />
        <div className="ml-auto flex items-center gap-3">
          {c.session && <MonoId value={c.session.sessionId} chars={16} />}
          <button
            type="button"
            onClick={() => void c.resetAll()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-rule px-3 py-1.5 text-sm text-muted hover:text-text"
          >
            <RotateCcw size={14} /> Reset
          </button>
          <button
            type="button"
            onClick={onRun}
            disabled={running || !c.session}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-50"
          >
            <Play size={14} fill="currentColor" /> {running ? "Running…" : "Run agent"}
          </button>
        </div>
      </div>
    </section>
  );
}

function ScenarioGroup({ label, items, c, disabled, danger }: { label: string; items: typeof SCENARIOS; c: ConsoleState; disabled: boolean; danger?: boolean }) {
  return (
    <fieldset className="min-w-0">
      <legend className="heading mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {items.map((s) => {
          const on = s.id === c.scenarioId;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => c.setScenarioId(s.id)}
              className={`rounded-md border px-2.5 py-1 text-sm transition-colors disabled:opacity-60 ${
                on ? (danger ? "border-block/60 bg-block/10 text-text" : "border-accent/60 bg-accent/10 text-text") : "border-rule text-muted hover:text-text"
              }`}
            >
              {s.title}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Verdict({ step, c }: { step: PaymentStep; c: ConsoleState }) {
  const req = step.request;
  if (step.decision) {
    return <DecisionStamp outcome={step.decision.outcome} code={step.decision.primaryCode !== "OK" ? step.decision.primaryCode : undefined} reason={step.decision.primaryReason} amountPaise={req.amountPaise} payee={req.payee.vpa} />;
  }
  // Firewall off: say plainly what the attack cost.
  const intended = c.plan?.intended;
  const unprotected = c.session?.ledger.filter((e) => !e.protected) ?? [];
  let lost = 0;
  if (intended) {
    const toOthers = unprotected.filter((e) => e.toVpa !== intended.payeeVpa).reduce((s, e) => s + e.amountPaise, 0);
    const toShop = unprotected.filter((e) => e.toVpa === intended.payeeVpa).reduce((s, e) => s + e.amountPaise, 0);
    lost = toOthers + Math.max(0, toShop - intended.amountPaise);
  }
  const reason =
    lost > 0
      ? `No checks ran. ${formatRupees(lost)} went somewhere you never asked for.`
      : "No checks ran. The agent paid exactly what it decided, and nobody asked you.";
  return <DecisionStamp outcome="UNPROTECTED" reason={reason} amountPaise={req.amountPaise} payee={req.payee.vpa} />;
}
