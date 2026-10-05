// Audit trail: the bank's hash-chained, signed receipts — verified here in the browser.
// Tamper demo: change one amount (only in this browser) and watch the chain break from there on.

import { Dialog } from "radix-ui";
import { CircleCheck, CircleX, FlaskConical, Link2, RotateCcw, ShieldCheck, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { canonical } from "../core/crypto/canonical";
import { receiptBody, verifyChain, type ReceiptCheck } from "../core/crypto/chain";
import { formatRupees } from "../core/money";
import type { Receipt } from "../core/types";
import { BANK_KEY_ID, BANK_PUBKEY } from "../lib/agentKey";
import { api } from "../lib/api";
import { OUTCOME_COLOR, OUTCOME_LABEL } from "../ui/primitives";

const statusDot: Record<string, string> = { pass: "bg-approve", warn: "bg-stepup", error: "bg-stepup", fail: "bg-block", skipped: "bg-rule-strong" };

export function Audit() {
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState<Map<number, ReceiptCheck> | null>(null);
  const [firstBad, setFirstBad] = useState<number | null>(null);
  const [tampered, setTampered] = useState<number | null>(null);
  const [open, setOpen] = useState<Receipt | null>(null);

  const load = async () => {
    setError(null);
    setChecks(null);
    setTampered(null);
    try {
      const { receipts } = await api.receipts();
      setReceipts([...receipts].sort((a, b) => a.seq - b.seq));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  useEffect(() => void load(), []);

  const verify = (list: Receipt[] | null = receipts) => {
    if (!list?.length) return;
    const v = verifyChain(list, BANK_PUBKEY);
    setChecks(new Map(v.results.map((r) => [r.seq, r])));
    setFirstBad(v.firstBadSeq);
  };

  /** Change one receipt's amount in this browser only, then re-verify. */
  const tamper = () => {
    if (!receipts?.length) return;
    const target = receipts[Math.floor(receipts.length / 2)]!;
    const next = receipts.map((r) => (r.seq === target.seq ? { ...r, amountPaise: r.amountPaise + 100_000 } : r));
    setReceipts(next);
    setTampered(target.seq);
    verify(next);
  };

  const rows = receipts ?? [];
  const verdict = useMemo(() => {
    if (!checks) return null;
    return firstBad === null ? "ok" : "broken";
  }, [checks, firstBad]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Audit trail</h1>
          <p className="mt-1 max-w-2xl text-muted">
            Every decision the bank makes gets a receipt, signed with the bank's key and linked to the one before it. Your browser checks every signature and link itself — no need to trust the server.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => verify()} disabled={!rows.length} className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-50">
            <ShieldCheck size={16} /> Verify chain
          </button>
          {tampered === null ? (
            <button type="button" onClick={tamper} disabled={rows.length < 2} className="inline-flex items-center gap-2 rounded-md border border-block/50 px-4 py-2 text-sm text-block hover:bg-block/10 disabled:opacity-50">
              <FlaskConical size={16} /> Tamper demo
            </button>
          ) : (
            <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-md border border-rule px-4 py-2 text-sm text-muted hover:text-text">
              <RotateCcw size={16} /> Restore the real receipts
            </button>
          )}
        </div>
      </header>

      {verdict && (
        <div
          role="status"
          className={`mt-5 flex items-start gap-3 rounded-[10px] border-2 px-4 py-3 ${verdict === "ok" ? "border-approve/60 bg-approve/5" : "border-block/60 bg-block/5"}`}
        >
          {verdict === "ok" ? <CircleCheck className="mt-0.5 shrink-0 text-approve" /> : <CircleX className="mt-0.5 shrink-0 text-block" />}
          <div>
            <div className={`font-semibold ${verdict === "ok" ? "text-approve" : "text-block"}`}>
              {verdict === "ok" ? `All ${rows.length} receipts verified on this device` : `Chain broken at receipt #${firstBad}`}
            </div>
            <p className="mt-0.5 text-sm text-muted">
              {verdict === "ok"
                ? `Every hash matches its contents, every receipt links to the one before it, and every signature checks out against the bank's public key (${BANK_KEY_ID || "bank key"}).`
                : tampered !== null
                  ? `Receipt #${tampered}'s amount was changed by ₹1,000 in this browser. Its hash no longer matches its contents, and because each receipt commits to the one before it, every receipt after it can no longer be trusted either. Nobody can quietly edit history.`
                  : "A receipt doesn't match its hash or signature. Everything after it can't be trusted."}
            </p>
          </div>
        </div>
      )}

      {error && <p role="alert" className="mt-5 rounded-md border border-block/40 bg-block/10 px-3 py-2 text-sm text-block">{error}</p>}

      <div className="panel mt-5 overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-rule text-left text-xs text-muted">
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Time</th>
              <th className="px-3 py-2 font-medium">Outcome</th>
              <th className="px-3 py-2 text-right font-medium">Amount</th>
              <th className="px-3 py-2 font-medium">Payee</th>
              <th className="px-3 py-2 font-medium">Layers</th>
              <th className="px-3 py-2 font-medium">Hash</th>
              <th className="px-3 py-2 font-medium">Previous</th>
              <th className="px-3 py-2 font-medium">Check</th>
            </tr>
          </thead>
          <tbody>
            {receipts === null && (
              <tr><td colSpan={9} className="px-3 py-6 text-center text-muted">Loading receipts…</td></tr>
            )}
            {receipts !== null && rows.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-6 text-center text-muted">No receipts yet. Run a scenario on the console or launch an attack in the Arena.</td></tr>
            )}
            {rows.map((r) => {
              const c = checks?.get(r.seq);
              const bad = c && !c.trusted;
              return (
                <tr
                  key={r.id}
                  onClick={() => setOpen(r)}
                  className={`cursor-pointer border-b border-rule/60 last:border-0 hover:bg-panel-2 ${bad ? "bg-block/10" : ""} ${tampered === r.seq ? "outline outline-1 -outline-offset-1 outline-block" : ""}`}
                >
                  <td className="mono px-3 py-2 text-muted">{r.seq}</td>
                  <td className="mono px-3 py-2 text-xs text-muted">{new Date(r.issuedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                  <td className="px-3 py-2 font-medium" style={{ color: OUTCOME_COLOR[r.outcome] }}>{OUTCOME_LABEL[r.outcome]}</td>
                  <td className={`mono px-3 py-2 text-right ${tampered === r.seq ? "text-block" : ""}`}>{formatRupees(r.amountPaise)}</td>
                  <td className="mono max-w-[180px] truncate px-3 py-2 text-xs">{r.payeeVpa}</td>
                  <td className="px-3 py-2">
                    <span className="flex gap-1" aria-label={r.checks.map((x) => `${x.layer} ${x.status}`).join(", ")}>
                      {(r.checks.length ? r.checks : [{ layer: "-", status: "skipped" }]).map((x, i) => (
                        <i key={i} className={`size-2 rounded-full ${statusDot[x.status] ?? "bg-rule-strong"}`} title={`${x.layer} ${x.status}`} />
                      ))}
                    </span>
                  </td>
                  <td className="mono px-3 py-2 text-xs text-muted">{r.hash.slice(0, 10)}…</td>
                  <td className="mono px-3 py-2 text-xs text-faint">{r.prevHash.slice(0, 10)}…</td>
                  <td className="px-3 py-2">
                    {!c ? <span className="text-xs text-faint">—</span> : c.trusted ? <CircleCheck size={16} className="text-approve" aria-label="Verified" /> : <span className="flex items-center gap-1 text-xs text-block"><CircleX size={16} /> {!c.hashOk ? "hash" : !c.signatureOk ? "signature" : !c.linkOk ? "link" : "after break"}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-faint">Showing the latest {rows.length} receipts across all sessions and the Arena. Click a row to see its signed contents.</p>

      <ReceiptDrawer receipt={open} check={open ? checks?.get(open.seq) : undefined} onClose={() => setOpen(null)} />
    </div>
  );
}

function ReceiptDrawer({ receipt, check, onClose }: { receipt: Receipt | null; check?: ReceiptCheck; onClose: () => void }) {
  return (
    <Dialog.Root open={!!receipt} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 w-full max-w-xl overflow-y-auto border-l border-rule bg-panel p-5" aria-describedby={undefined}>
          {receipt && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Dialog.Title className="text-lg font-semibold">Receipt #{receipt.seq}</Dialog.Title>
                  <p className="mono text-xs text-muted">{receipt.id}</p>
                </div>
                <Dialog.Close className="rounded p-1 text-muted hover:text-text" aria-label="Close"><X size={18} /></Dialog.Close>
              </div>
              <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-muted">Outcome</dt>
                <dd style={{ color: OUTCOME_COLOR[receipt.outcome] }}>{OUTCOME_LABEL[receipt.outcome]}</dd>
                <dt className="text-muted">Amount</dt>
                <dd className="mono">{formatRupees(receipt.amountPaise)}</dd>
                <dt className="text-muted">UTR</dt>
                <dd className="mono text-muted">{receipt.utr ?? "— no money moved"}</dd>
                <dt className="text-muted">Signed by</dt>
                <dd className="mono text-muted">{receipt.keyId}</dd>
                {check && (
                  <>
                    <dt className="text-muted">Check</dt>
                    <dd className={check.trusted ? "text-approve" : "text-block"}>
                      hash {check.hashOk ? "✓" : "✗"} · signature {check.signatureOk ? "✓" : "✗"} · link {check.linkOk ? "✓" : "✗"}
                    </dd>
                  </>
                )}
              </dl>
              <h3 className="heading mt-5">What the bank signed</h3>
              <p className="mt-1 text-xs text-muted">The receipt's contents as canonical JSON (keys sorted, no spaces). Its SHA-256 is the hash; the bank's Ed25519 signature covers that hash.</p>
              <pre className="mono mt-2 max-h-72 overflow-auto rounded-md border border-rule bg-panel-2 p-3 text-[11px] leading-relaxed whitespace-pre-wrap break-all text-muted">{canonical(receiptBody(receipt))}</pre>
              <dl className="mt-3 space-y-2 text-xs">
                <div><dt className="text-muted">Hash</dt><dd className="mono break-all">{receipt.hash}</dd></div>
                <div><dt className="flex items-center gap-1 text-muted"><Link2 size={12} /> Previous hash</dt><dd className="mono break-all text-faint">{receipt.prevHash}</dd></div>
                <div><dt className="text-muted">Signature</dt><dd className="mono break-all text-faint">{receipt.signature}</dd></div>
              </dl>
              <Link to={`/receipt/${receipt.id}`} className="mt-4 inline-block text-sm text-accent hover:underline">Open the public receipt page</Link>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
