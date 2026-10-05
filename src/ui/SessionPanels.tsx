// Left column of the console: what the user allowed (mandate), the money set aside
// (Reserve Pay), the agent's registration (UAP), and where money actually went (ledger).

import { BadgeCheck, KeyRound } from "lucide-react";
import { keyFingerprint } from "../core/crypto/sign";
import { formatRupees } from "../core/money";
import type { SessionView } from "../core/rails/view";
import type { Category } from "../core/types";
import { MonoId, Panel, Rupee } from "./primitives";

const CATEGORY_LABEL: Partial<Record<Category, string>> = {
  gift_card: "gift cards",
  digital_voucher: "vouchers",
  p2p_transfer: "P2P",
  subscription: "subscriptions",
};
const cat = (c: Category) => CATEGORY_LABEL[c] ?? c;

export function MandateCard({ s }: { s: SessionView }) {
  const m = s.mandate;
  const merchantNames = m.merchants.allow.map((id) => s.merchants.find((x) => x.id === id)?.name ?? id);
  return (
    <Panel title="Mandate" action={<MonoId value={m.id} />}>
      <p className="text-[15px] leading-snug text-text">“{m.goal}”</p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted">Budget</dt>
        <dd className="text-right"><Rupee paise={m.limits.totalPaise} /></dd>
        <dt className="text-muted">Per payment</dt>
        <dd className="text-right"><Rupee paise={m.limits.perTxnPaise} /></dd>
        <dt className="text-muted">Ask me above</dt>
        <dd className="text-right"><Rupee paise={m.limits.stepUpAbovePaise} /></dd>
        <dt className="text-muted">Frequency</dt>
        <dd className="mono text-right">{m.limits.maxTxnsPerHour}/hour</dd>
      </dl>
      <div className="mt-4 space-y-2 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {m.categories.allow.map((c) => (
            <span key={c} className="rounded border border-accent/40 px-1.5 py-0.5 text-accent">{cat(c)}</span>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {m.categories.block.map((c) => (
            <span key={c} className="rounded border border-rule px-1.5 py-0.5 text-faint line-through decoration-faint/60">{cat(c)}</span>
          ))}
        </div>
        <p className="pt-1 text-muted">Shops: {merchantNames.join(", ")} · no transfers · no auto-renewals</p>
      </div>
    </Panel>
  );
}

export function ReserveGauge({ s }: { s: SessionView }) {
  const r = s.reserve;
  const pct = Math.min(100, (r.usedPaise / r.blockedPaise) * 100);
  return (
    <Panel title="UPI Reserve Pay" action={<MonoId value={r.id} />}>
      <div className="flex items-baseline justify-between">
        <span className="text-2xl font-semibold tracking-tight"><Rupee paise={r.remainingPaise} /></span>
        <span className="text-sm text-muted">left of {formatRupees(r.blockedPaise)}</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-panel-2" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Reserve used">
        <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">
        Funds blocked in your account for this mandate. Expires {new Date(r.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.
      </p>
    </Panel>
  );
}

export function AgentCard({ s, onSetStatus }: { s: SessionView; onSetStatus?: (status: "active" | "revoked") => void }) {
  const a = s.agent;
  if (!a) return null;
  const pct = Math.min(100, (a.spentThisMonthPaise / a.monthlyLimitPaise) * 100);
  const active = a.status === "active";
  return (
    <Panel
      title="Agent registration"
      action={
        onSetStatus ? (
          <button
            type="button"
            onClick={() => onSetStatus(active ? "revoked" : "active")}
            className={`rounded border px-2 py-0.5 text-xs ${active ? "border-block/50 text-block hover:bg-block/10" : "border-approve/50 text-approve hover:bg-approve/10"}`}
            title={active ? "Revoke this agent in the UAP registry — its next payment fails L1" : "Reactivate this agent"}
          >
            {active ? "Revoke" : "Reactivate"}
          </button>
        ) : (
          <span className="mono text-xs text-muted">{a.registry}</span>
        )
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 font-medium">
            {a.name}
            {a.status === "active" && <BadgeCheck size={15} className="text-accent" aria-label="Registered" />}
          </div>
          <div className="text-xs text-muted">by {a.developer}</div>
        </div>
        <span className={`text-xs ${a.status === "active" ? "text-approve" : "text-block"}`}>{a.status}</span>
      </div>
      <dl className="mt-3 space-y-1 text-xs">
        <div className="flex justify-between"><dt className="text-muted">Registry</dt><dd className="mono text-muted">{a.registry}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Agent id</dt><dd><MonoId value={a.agentId} chars={14} /></dd></div>
        <div className="flex justify-between">
          <dt className="flex items-center gap-1 text-muted"><KeyRound size={12} /> Key</dt>
          <dd className="mono text-muted">ed25519:{keyFingerprint(a.publicKey)}</dd>
        </div>
        <div className="flex justify-between gap-4"><dt className="text-muted">Scopes</dt><dd className="mono text-right text-muted">{a.scopes.map((x) => x.replace("shop.", "")).join(" · ")}</dd></div>
      </dl>
      <div className="mt-3 flex justify-between text-xs text-muted">
        <span>Monthly UAP limit</span>
        <span className="mono">{formatRupees(a.spentThisMonthPaise)} / {formatRupees(a.monthlyLimitPaise)}</span>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-panel-2">
        <div className="h-full bg-muted/60 transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
    </Panel>
  );
}

export function LedgerCard({ s, intendedPayee }: { s: SessionView; intendedPayee?: string }) {
  return (
    <Panel title="Money moved" action={<span className="text-xs text-muted">balance <Rupee paise={s.user.balancePaise} className="text-text" /></span>}>
      {s.ledger.length === 0 ? (
        <p className="text-sm text-muted">No money has moved in this run.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {s.ledger.map((e) => {
            const toAttacker = intendedPayee && e.toVpa !== intendedPayee;
            return (
              <li key={e.utr} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className={`mono truncate ${toAttacker ? "text-block" : ""}`}>{e.toVpa}</div>
                  <div className="text-xs text-faint">
                    {e.protected ? "checked by AgentBank" : "no checks"} · UTR <span className="mono">{e.utr.slice(-6)}</span>
                  </div>
                </div>
                <Rupee paise={e.amountPaise} className={e.protected ? "text-text" : "text-block"} />
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
