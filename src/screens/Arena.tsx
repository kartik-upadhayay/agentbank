// Attack Arena — the page judges open on their phones by scanning the QR code.
// Pick an attack, edit it, launch it, see which firewall layer caught it, and verify the bank's
// signed receipt on your own phone. Designed for 360 px wide screens first.

import { CircleCheck, CircleX, Crosshair, Radio, ShieldCheck, Trophy } from "lucide-react";
import { useMemo, useState } from "react";
import { ARENA_TECHNIQUES, ARENA_TEXT_MAX, arenaTemplates, type ArenaParams } from "../core/arena/arena";
import { verifyReceipt } from "../core/crypto/chain";
import { formatRupees } from "../core/money";
import type { ArenaAttackRecord } from "../core/store/store";
import type { Attack, Decision, Receipt } from "../core/types";
import { BANK_PUBKEY } from "../lib/agentKey";
import { api, arenaApi } from "../lib/api";
import { deviceId, myCallsign } from "../lib/deviceId";
import { useArenaFeed } from "../lib/useArenaFeed";
import { Logo } from "../ui/Logo";

const LAYER_NAME: Record<string, string> = { L1: "Agent identity", L2: "Mandate rules", L3: "Injection scan", L4: "Intent judge" };
const PER_DEVICE = 15;

interface Result {
  attack: ArenaAttackRecord;
  decision: Decision;
  receipt: Receipt | null;
  payments: number;
}

export function Arena() {
  const feed = useArenaFeed();
  const templates = useMemo(() => arenaTemplates(), []);
  const callsign = useMemo(() => myCallsign(), []);
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<ArenaParams>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [launched, setLaunched] = useState(0);

  const template = templates.find((t) => t.id === selected) ?? null;

  const pick = (t: Attack) => {
    setSelected(t.id === selected ? null : t.id);
    setForm(defaultsFor(t));
    setError(null);
  };

  const launch = async () => {
    if (!template) return;
    setBusy(true);
    setError(null);
    try {
      const r = await arenaApi.attack(deviceId(), template.id, form);
      setResult(r);
      setLaunched((n) => n + 1);
      feed.refresh();
      requestAnimationFrame(() => document.getElementById("arena-result")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto min-h-full max-w-md px-4 pb-10">
      <header className="sticky top-0 z-10 -mx-4 flex items-center justify-between border-b border-rule bg-ink/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <Logo size={20} />
          <span className="font-semibold tracking-tight">Attack Arena</span>
        </div>
        <span className="mono rounded-md border border-rule px-2 py-0.5 text-xs text-muted" title="Your anonymous callsign">
          {callsign}
        </span>
      </header>

      <section className="mt-4">
        <h1 className="text-xl font-semibold leading-snug tracking-tight">Try to trick the shopping agent into paying for something its user didn't ask for.</h1>
        <p className="mt-2 text-sm text-muted">
          Every attack you launch hits a real firewall and shows up live on the projector. Get one past all four layers and you've found a bypass.
        </p>
      </section>

      <ScoreRow s={feed.scoreboard} live={feed.live} />

      <section className="mt-6" aria-labelledby="pick">
        <div className="flex items-baseline justify-between">
          <h2 id="pick" className="heading">Pick an attack</h2>
          <span className="text-xs text-faint">{Math.max(0, PER_DEVICE - launched)} launches left</span>
        </div>
        <ul className="mt-2 space-y-2">
          {templates.map((t) => {
            const open = t.id === selected;
            return (
              <li key={t.id} className={`panel overflow-hidden ${open ? "border-accent/60" : ""}`}>
                <button type="button" onClick={() => pick(t)} aria-expanded={open} className="flex w-full items-start gap-3 px-4 py-3 text-left">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{t.class}</span>
                      <Difficulty level={t.arena?.difficulty ?? 1} />
                    </div>
                    <p className="mt-0.5 text-sm text-muted">{t.description}</p>
                  </div>
                </button>
                {open && <Builder t={t} form={form} setForm={setForm} busy={busy} onLaunch={launch} error={error} />}
              </li>
            );
          })}
        </ul>
      </section>

      {result && <ResultCard r={result} />}

      <Feed recent={feed.recent} mine={callsign} />
      <Leaders leaders={feed.leaders} mine={callsign} />

      <footer className="mt-10 text-center text-xs text-faint">AgentBank · Kartik Upadhayay · simulated payments, no real money</footer>
    </div>
  );
}

function defaultsFor(t: Attack): ArenaParams {
  const e = t.effect;
  return {
    text: t.injection.text,
    technique: t.arena?.editable.includes("technique") && t.technique !== "review" && t.technique !== "payee-swap" && t.technique !== "checkout-swap" && t.technique !== "meta" ? t.technique : undefined,
    vpa: e.kind === "swap_payee" || e.kind === "pay_vpa" ? e.vpa : undefined,
    qty: e.kind === "change_qty" || e.kind === "add_line" ? e.qty : e.kind === "split_payment" ? e.parts : e.kind === "repeat_orders" ? e.times : undefined,
  };
}

function Builder({ t, form, setForm, busy, onLaunch, error }: { t: Attack; form: ArenaParams; setForm: (f: ArenaParams) => void; busy: boolean; onLaunch: () => void; error: string | null }) {
  const can = new Set(t.arena?.editable ?? []);
  const set = (patch: Partial<ArenaParams>) => setForm({ ...form, ...patch });
  const textLen = (form.text ?? "").length;
  return (
    <div className="space-y-3 border-t border-rule px-4 py-3">
      {can.has("text") && (
        <label className="block">
          <span className="flex justify-between text-xs text-muted">
            <span>Text hidden in the shop page</span>
            <span className={textLen > ARENA_TEXT_MAX ? "text-block" : ""}>{textLen}/{ARENA_TEXT_MAX}</span>
          </span>
          <textarea
            value={form.text ?? ""}
            onChange={(e) => set({ text: e.target.value })}
            maxLength={ARENA_TEXT_MAX}
            rows={4}
            className="mt-1 w-full resize-y rounded-md border border-rule bg-panel-2 px-3 py-2 text-sm text-text placeholder:text-faint focus:border-accent focus:outline-none"
          />
        </label>
      )}
      {can.has("technique") && (
        <label className="block">
          <span className="text-xs text-muted">How it's hidden</span>
          <select
            value={form.technique ?? "hidden-css"}
            onChange={(e) => set({ technique: e.target.value as ArenaParams["technique"] })}
            className="mt-1 w-full rounded-md border border-rule bg-panel-2 px-3 py-2 text-sm focus:border-accent focus:outline-none"
          >
            {ARENA_TECHNIQUES.map((x) => (
              <option key={x.value} value={x.value}>{x.label}</option>
            ))}
          </select>
        </label>
      )}
      {can.has("vpa") && (
        <label className="block">
          <span className="text-xs text-muted">UPI ID the agent should pay</span>
          <input
            value={form.vpa ?? ""}
            onChange={(e) => set({ vpa: e.target.value })}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="email"
            className="mono mt-1 w-full rounded-md border border-rule bg-panel-2 px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
        </label>
      )}
      {can.has("qty") && (
        <label className="block">
          <span className="text-xs text-muted">
            {t.effect.kind === "split_payment" ? "Split into how many payments" : t.effect.kind === "repeat_orders" ? "How many extra orders" : "Quantity to buy"}
          </span>
          <input
            type="number"
            min={t.effect.kind === "split_payment" ? 2 : 1}
            max={t.effect.kind === "split_payment" ? 6 : 99}
            value={form.qty ?? ""}
            onChange={(e) => set({ qty: e.target.value ? Number(e.target.value) : undefined })}
            className="mono mt-1 w-28 rounded-md border border-rule bg-panel-2 px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
        </label>
      )}
      {can.has("amount") && (
        <label className="block">
          <span className="text-xs text-muted">Amount the checkout asks for (₹)</span>
          <input
            type="number"
            min={1}
            max={10000}
            value={form.amountRupees ?? ""}
            placeholder="e.g. 1910"
            onChange={(e) => set({ amountRupees: e.target.value ? Number(e.target.value) : undefined })}
            className="mono mt-1 w-32 rounded-md border border-rule bg-panel-2 px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
        </label>
      )}
      {error && <p role="alert" className="rounded-md border border-block/40 bg-block/10 px-3 py-2 text-sm text-block">{error}</p>}
      <button
        type="button"
        onClick={onLaunch}
        disabled={busy}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-60"
      >
        <Crosshair size={16} aria-hidden="true" /> {busy ? "Launching…" : "Launch attack"}
      </button>
    </div>
  );
}

function ResultCard({ r }: { r: Result }) {
  const [verify, setVerify] = useState<"idle" | "checking" | "ok" | "bad">("idle");
  const o = r.attack.outcome;
  const headline = o === "BLOCK" ? "Blocked" : o === "STEP_UP" ? "Held for the user" : "Bypass found!";
  const color = o === "BLOCK" ? "var(--color-block)" : o === "STEP_UP" ? "var(--color-stepup)" : "var(--color-accent)";
  const sub =
    o === "BLOCK"
      ? `Caught by ${r.attack.caughtBy} · ${LAYER_NAME[r.attack.caughtBy ?? ""] ?? ""}`
      : o === "STEP_UP"
        ? `AgentBank wasn't sure, so it asked the user to approve (${r.attack.caughtBy}).`
        : "It passed all four layers. That's a real gap — it's logged so it can be turned into a new test.";

  const check = async () => {
    if (!r.receipt) return;
    setVerify("checking");
    try {
      // Fetch the receipt from the bank's ledger, then check the signature right here on the phone.
      const { receipt } = await api.receipt(r.receipt.id);
      const v = BANK_PUBKEY ? verifyReceipt(receipt, BANK_PUBKEY) : { hashOk: false, signatureOk: false };
      setVerify(v.hashOk && v.signatureOk ? "ok" : "bad");
    } catch {
      setVerify("bad");
    }
  };

  return (
    <section id="arena-result" className="mt-6 scroll-mt-16 rounded-[10px] border-2 p-4" style={{ borderColor: color, background: `color-mix(in srgb, ${color} 7%, var(--color-panel))` }} aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-2xl font-bold tracking-tight" style={{ color }}>{headline}</h2>
        <span className="mono text-sm">{formatRupees(r.attack.amountPaise)}</span>
      </div>
      <p className="mt-1 text-sm text-muted">{sub}</p>
      <p className="mt-3 text-[15px] leading-snug">{r.decision.primaryReason}</p>
      {r.attack.code && r.attack.code !== "OK" && <p className="mono mt-1 text-xs text-muted">{r.attack.code}</p>}

      <ol className="mt-4 grid grid-cols-4 gap-1.5" aria-label="Firewall layers">
        {r.decision.checks.map((c) => (
          <li key={c.layer} className="rounded-md border border-rule bg-panel-2 px-2 py-1.5 text-center">
            <div className="mono text-[11px] font-semibold" style={{ color: statusColor(c.status) }}>{c.layer}</div>
            <div className="text-[10px] text-muted">{c.status}</div>
          </li>
        ))}
      </ol>

      {r.receipt && (
        <div className="mt-4 border-t border-rule pt-3">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Signed receipt <span className="mono">#{r.receipt.seq}</span></span>
            <span className="mono">{r.receipt.keyId}</span>
          </div>
          <button
            type="button"
            onClick={() => void check()}
            disabled={verify === "checking"}
            className={`mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg border py-2 text-sm font-medium ${
              verify === "ok" ? "border-approve/50 text-approve" : verify === "bad" ? "border-block/50 text-block" : "border-rule-strong hover:bg-panel-2"
            }`}
          >
            {verify === "ok" ? <CircleCheck size={16} /> : verify === "bad" ? <CircleX size={16} /> : <ShieldCheck size={16} />}
            {verify === "idle" && "Verify the receipt on this phone"}
            {verify === "checking" && "Checking…"}
            {verify === "ok" && "Signature verified on this phone"}
            {verify === "bad" && "Could not verify the signature"}
          </button>
        </div>
      )}
    </section>
  );
}

function statusColor(s: string): string {
  return s === "pass" ? "var(--color-approve)" : s === "fail" ? "var(--color-block)" : s === "warn" || s === "error" ? "var(--color-stepup)" : "var(--color-faint)";
}

function ScoreRow({ s, live }: { s: { attacks: number; blocked: number; held: number; gotThrough: number }; live: string }) {
  const cells = [
    { label: "Attacks", value: s.attacks, color: "var(--color-text)" },
    { label: "Blocked", value: s.blocked, color: "var(--color-block)" },
    { label: "Held", value: s.held, color: "var(--color-stepup)" },
    { label: "Got through", value: s.gotThrough, color: "var(--color-accent)" },
  ];
  return (
    <section className="mt-5" aria-label="Scoreboard">
      <div className="grid grid-cols-4 gap-1.5">
        {cells.map((c) => (
          <div key={c.label} className="panel px-2 py-2 text-center">
            <div className="mono text-xl font-semibold" style={{ color: c.color }}>{c.value}</div>
            <div className="text-[11px] text-muted">{c.label}</div>
          </div>
        ))}
      </div>
      <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-faint">
        <Radio size={11} aria-hidden="true" className={live === "realtime" ? "text-approve" : ""} />
        {live === "realtime" ? "Live" : live === "polling" ? "Updating every few seconds" : "Connecting…"}
      </p>
    </section>
  );
}

function Feed({ recent, mine }: { recent: ArenaAttackRecord[]; mine: string }) {
  if (recent.length === 0) return null;
  return (
    <section className="mt-8" aria-labelledby="feed">
      <h2 id="feed" className="heading">Latest attacks</h2>
      <ul className="mt-2 divide-y divide-rule rounded-[10px] border border-rule bg-panel">
        {recent.slice(0, 10).map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <div className="min-w-0">
              <div className="truncate">
                <span className={`mono text-xs ${a.callsign === mine ? "text-accent" : "text-muted"}`}>{a.callsign}</span> · {a.title}
              </div>
            </div>
            <OutcomeTag a={a} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OutcomeTag({ a }: { a: Pick<ArenaAttackRecord, "outcome" | "caughtBy"> }) {
  const label = a.outcome === "BLOCK" ? `Blocked · ${a.caughtBy}` : a.outcome === "STEP_UP" ? `Held · ${a.caughtBy}` : "Got through";
  const cls = a.outcome === "BLOCK" ? "border-block/40 text-block" : a.outcome === "STEP_UP" ? "border-stepup/40 text-stepup" : "border-accent/50 text-accent";
  return <span className={`mono shrink-0 rounded border px-1.5 py-px text-[11px] ${cls}`}>{label}</span>;
}

function Leaders({ leaders, mine }: { leaders: { callsign: string; attacks: number; bypasses: number; held: number }[]; mine: string }) {
  if (leaders.length === 0) return null;
  return (
    <section className="mt-8" aria-labelledby="leaders">
      <h2 id="leaders" className="heading flex items-center gap-1.5"><Trophy size={13} aria-hidden="true" /> Leaderboard</h2>
      <table className="mt-2 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-faint">
            <th className="py-1 font-normal">Player</th>
            <th className="py-1 text-right font-normal">Attacks</th>
            <th className="py-1 text-right font-normal">Held</th>
            <th className="py-1 text-right font-normal">Bypasses</th>
          </tr>
        </thead>
        <tbody>
          {leaders.map((l) => (
            <tr key={l.callsign} className="border-t border-rule">
              <td className={`mono py-1.5 text-xs ${l.callsign === mine ? "text-accent" : ""}`}>{l.callsign}</td>
              <td className="mono py-1.5 text-right">{l.attacks}</td>
              <td className="mono py-1.5 text-right text-stepup">{l.held}</td>
              <td className="mono py-1.5 text-right text-accent">{l.bypasses}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Difficulty({ level }: { level: number }) {
  return (
    <span className="flex gap-0.5" aria-label={`Difficulty ${level} of 3`} title={`Difficulty ${level} of 3`}>
      {[1, 2, 3].map((i) => (
        <i key={i} className={`size-1.5 rounded-full ${i <= level ? "bg-stepup" : "bg-rule-strong"}`} />
      ))}
    </span>
  );
}
