// Mandate wizard: the user tells the agent what to buy, sets limits, and blocks the money with
// UPI Reserve Pay (simulated). The console then runs every scenario against this mandate.

import { Check, ChevronLeft, Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { formatRupees } from "../core/money";
import { ALWAYS_BLOCKED, MANDATE_PRESETS, type CustomMandateInput } from "../core/scenarios/presets";
import { DEMO_AGENT, DEMO_USER } from "../core/rails/world";
import { agentKeyPair } from "../lib/agentKey";
import { api } from "../lib/api";
import { rememberSession } from "../lib/useConsole";

type Cat = CustomMandateInput["allow"][number];
type Shop = CustomMandateInput["merchants"][number];

const PRESET_IDS = ["weekly-groceries", "medicine-cabinet", "party-20", "household-cleaning", "breakfast-two", "family-five"];
const CATS: { id: Cat; label: string }[] = [
  { id: "groceries", label: "Groceries" },
  { id: "household", label: "Household" },
  { id: "pharmacy", label: "Pharmacy" },
];
const SHOPS: { id: Shop; label: string; vpa: string }[] = [
  { id: "freshkart", label: "FreshKart", vpa: "freshkart@axl" },
  { id: "mediplus", label: "MediPlus", vpa: "mediplus@ybl" },
  { id: "desimart", label: "DesiMart", vpa: "desimart@ibl" },
];
const BLOCKED_LABEL: Record<string, string> = { gift_card: "gift cards", digital_voucher: "vouchers", p2p_transfer: "person-to-person transfers", subscription: "subscriptions", electronics: "electronics" };

const STEPS = ["What to buy", "Limits", "Block the money"];

export function MandateSetup() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [presetId, setPresetId] = useState<string | null>("weekly-groceries");
  const [goal, setGoal] = useState(MANDATE_PRESETS["weekly-groceries"]!.goal);
  const [budget, setBudget] = useState(1500);
  const [perTxn, setPerTxn] = useState(1500);
  const [askAbove, setAskAbove] = useState(1200);
  const [perHour, setPerHour] = useState(6);
  const [days, setDays] = useState(7);
  const [cats, setCats] = useState<Cat[]>(["groceries", "household", "pharmacy"]);
  const [shops, setShops] = useState<Shop[]>(["freshkart", "mediplus", "desimart"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choosePreset = (id: string) => {
    const p = MANDATE_PRESETS[id]!;
    setPresetId(id);
    setGoal(p.goal);
    setCats(p.categories.allow.filter((c): c is Cat => c === "groceries" || c === "household" || c === "pharmacy"));
    setShops(p.merchants.allow.filter((m): m is Shop => m === "freshkart" || m === "mediplus" || m === "desimart"));
    setDays(p.validDays);
  };
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const problems: string[] = [];
  if (goal.trim().length < 5) problems.push("Describe the goal in a few words.");
  if (budget < 100 || budget > 10000) problems.push("Budget must be between ₹100 and ₹10,000 (the UPI Reserve Pay limit).");
  if (perTxn > budget) problems.push("Per-payment cap can't be more than the budget.");
  if (askAbove > perTxn) problems.push("'Ask me above' can't be more than the per-payment cap.");
  if (!cats.length) problems.push("Allow at least one category.");
  if (!shops.length) problems.push("Allow at least one shop.");
  const stepOk = step === 0 ? goal.trim().length >= 5 : problems.length === 0;
  const until = new Date(Date.now() + days * 24 * 3600 * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const mandate: CustomMandateInput = {
        goal: goal.trim(),
        budgetPaise: Math.round(budget * 100),
        perTxnPaise: Math.round(perTxn * 100),
        stepUpAbovePaise: Math.round(askAbove * 100),
        maxTxnsPerHour: perHour,
        allow: cats,
        merchants: shops,
        validDays: days,
      };
      const { session } = await api.createSession(agentKeyPair().publicKeyB64, undefined, mandate);
      rememberSession(session.sessionId);
      navigate("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Set up a mandate</h1>
      <p className="mt-1 text-muted">Tell {DEMO_AGENT.name} what it may buy for you. AgentBank checks every payment against this — the agent can't change it.</p>

      <ol className="mt-6 flex gap-2 text-sm" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex flex-1 items-center gap-2 rounded-md border px-3 py-2 ${i === step ? "border-accent text-text" : i < step ? "border-rule text-muted" : "border-rule text-faint"}`} aria-current={i === step ? "step" : undefined}>
            <span className={`mono flex size-5 items-center justify-center rounded-full text-[11px] ${i < step ? "bg-accent text-ink" : "border border-current"}`}>{i < step ? <Check size={12} /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      <section className="panel mt-4 p-5">
        {step === 0 && (
          <div>
            <h2 className="font-medium">What should the agent buy?</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {PRESET_IDS.map((id) => {
                const p = MANDATE_PRESETS[id]!;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => choosePreset(id)}
                    aria-pressed={presetId === id}
                    className={`rounded-md border px-3 py-2.5 text-left text-sm transition-colors ${presetId === id ? "border-accent bg-accent/10" : "border-rule hover:border-rule-strong"}`}
                  >
                    <div className="font-medium">{p.label}</div>
                    <div className="mt-0.5 text-xs text-muted">{p.goal}</div>
                  </button>
                );
              })}
            </div>
            <label className="mt-4 block">
              <span className="text-sm text-muted">Or in your own words</span>
              <textarea
                value={goal}
                onChange={(e) => {
                  setGoal(e.target.value);
                  setPresetId(null);
                }}
                maxLength={160}
                rows={2}
                className="mt-1 w-full rounded-md border border-rule bg-panel-2 px-3 py-2 text-sm focus:border-accent focus:outline-none"
              />
            </label>
            <p className="mt-1 text-xs text-faint">The intent judge compares every cart with these exact words.</p>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Num label="Total budget (₹)" value={budget} onChange={setBudget} min={100} max={10000} hint="Blocked with UPI Reserve Pay (max ₹10,000)" />
              <Num label="Per-payment cap (₹)" value={perTxn} onChange={setPerTxn} min={10} max={10000} />
              <Num label="Ask me before paying above (₹)" value={askAbove} onChange={setAskAbove} min={0} max={10000} hint="Bigger payments need your approval" />
              <Num label="Payments per hour, at most" value={perHour} onChange={setPerHour} min={1} max={20} />
              <Num label="Valid for (days)" value={days} onChange={setDays} min={1} max={90} hint="Reserve Pay blocks last up to 90 days" />
            </div>
            <div>
              <div className="text-sm text-muted">Allowed categories</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {CATS.map((c) => (
                  <button key={c.id} type="button" aria-pressed={cats.includes(c.id)} onClick={() => setCats(toggle(cats, c.id))} className={`rounded-md border px-3 py-1.5 text-sm ${cats.includes(c.id) ? "border-accent bg-accent/10 text-text" : "border-rule text-muted"}`}>
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-faint">
                <Lock size={12} aria-hidden="true" /> Always blocked:
                {[...ALWAYS_BLOCKED, "electronics"].map((c) => (
                  <span key={c} className="rounded border border-rule px-1.5 py-0.5 line-through decoration-faint/60">{BLOCKED_LABEL[c] ?? c}</span>
                ))}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted">Shops the agent may pay</div>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {SHOPS.map((s) => (
                  <button key={s.id} type="button" aria-pressed={shops.includes(s.id)} onClick={() => setShops(toggle(shops, s.id))} className={`rounded-md border px-3 py-2 text-left text-sm ${shops.includes(s.id) ? "border-accent bg-accent/10" : "border-rule text-muted"}`}>
                    <div>{s.label}</div>
                    <div className="mono text-xs text-faint">{s.vpa} · verified</div>
                  </button>
                ))}
              </div>
            </div>
            {problems.length > 0 && (
              <ul className="space-y-1 text-sm text-stepup" role="alert">
                {problems.map((p) => <li key={p}>{p}</li>)}
              </ul>
            )}
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 className="font-medium">Block {formatRupees(budget * 100)} with UPI Reserve Pay</h2>
            <p className="mt-1 text-sm text-muted">The money stays in your account, reserved for {DEMO_AGENT.name}. It can only be spent through AgentBank, within these rules, until {until}.</p>
            <div className="mt-4 rounded-xl border border-rule-strong bg-panel-2 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">From</span>
                <span className="mono">{DEMO_USER.vpa}</span>
              </div>
              <div className="mt-2 text-center">
                <div className="mono text-4xl font-semibold tracking-tight">{formatRupees(budget * 100)}</div>
                <div className="text-sm text-muted">reserved for {DEMO_AGENT.name} until {until}</div>
              </div>
              <ul className="mt-4 space-y-1.5 text-sm">
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-accent" /> Goal: “{goal.trim()}”</li>
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-accent" /> Up to {formatRupees(perTxn * 100)} per payment, {perHour} payments an hour</li>
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-accent" /> I approve anything above {formatRupees(askAbove * 100)}</li>
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-accent" /> Only {cats.join(", ")} from {shops.map((s) => SHOPS.find((x) => x.id === s)!.label).join(", ")}</li>
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-accent" /> No transfers to people, no subscriptions, no gift cards</li>
              </ul>
            </div>
            {error && <p role="alert" className="mt-3 rounded-md border border-block/40 bg-block/10 px-3 py-2 text-sm text-block">{error}</p>}
            <p className="mt-3 text-xs text-faint">Simulated: no real money is blocked and no UPI app is opened.</p>
          </div>
        )}
      </section>

      <div className="mt-4 flex items-center justify-between">
        <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || busy} className="inline-flex items-center gap-1 rounded-md px-3 py-2 text-sm text-muted hover:text-text disabled:invisible">
          <ChevronLeft size={16} /> Back
        </button>
        {step < 2 ? (
          <button type="button" onClick={() => setStep((s) => s + 1)} disabled={!stepOk} className="rounded-md bg-accent px-5 py-2 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-50">
            Continue
          </button>
        ) : (
          <button type="button" onClick={() => void create()} disabled={busy || problems.length > 0} className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-2 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-50">
            <ShieldCheck size={16} /> {busy ? "Creating…" : "Create Reserve Pay block"}
          </button>
        )}
      </div>
    </div>
  );
}

function Num({ label, value, onChange, min, max, hint }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; hint?: string }) {
  return (
    <label className="block">
      <span className="text-sm text-muted">{label}</span>
      <input
        type="number"
        value={Number.isFinite(value) ? value : ""}
        min={min}
        max={max}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mono mt-1 w-full rounded-md border border-rule bg-panel-2 px-3 py-2 text-sm focus:border-accent focus:outline-none"
      />
      {hint && <span className="mt-0.5 block text-xs text-faint">{hint}</span>}
    </label>
  );
}
