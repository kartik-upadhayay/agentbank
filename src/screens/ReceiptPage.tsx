// Public receipt page: anyone with the link can check a receipt's signature on their own device.

import { CircleCheck, CircleX, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { verifyReceipt } from "../core/crypto/chain";
import { formatRupees } from "../core/money";
import type { Receipt } from "../core/types";
import { BANK_PUBKEY } from "../lib/agentKey";
import { api } from "../lib/api";
import { Logo } from "../ui/Logo";
import { OUTCOME_COLOR, OUTCOME_LABEL } from "../ui/primitives";

export function ReceiptPage() {
  const { id = "" } = useParams();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ hashOk: boolean; signatureOk: boolean } | null>(null);

  useEffect(() => {
    api
      .receipt(id)
      .then(({ receipt }) => {
        setReceipt(receipt);
        setResult(BANK_PUBKEY ? verifyReceipt(receipt, BANK_PUBKEY) : null);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  const ok = result?.hashOk && result.signatureOk;
  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <div className="flex items-center gap-2">
        <Logo />
        <span className="font-semibold tracking-tight">AgentBank receipt</span>
      </div>
      {error && <p role="alert" className="mt-6 rounded-md border border-block/40 bg-block/10 px-3 py-2 text-sm text-block">{error === "Request failed (404)" ? "No receipt with this id." : error}</p>}
      {!receipt && !error && <p className="mt-6 text-muted">Loading…</p>}
      {receipt && (
        <>
          <div className={`mt-6 flex items-start gap-3 rounded-[10px] border-2 px-4 py-3 ${ok ? "border-approve/60 bg-approve/5" : "border-block/60 bg-block/5"}`}>
            {ok ? <CircleCheck className="mt-0.5 shrink-0 text-approve" /> : <CircleX className="mt-0.5 shrink-0 text-block" />}
            <div>
              <div className={`font-semibold ${ok ? "text-approve" : "text-block"}`}>{ok ? "Verified on this device" : "Could not verify this receipt"}</div>
              <p className="mt-0.5 text-sm text-muted">
                {ok
                  ? "This receipt's contents match its hash, and the hash is signed by the bank's key. Your device checked this itself."
                  : `Hash ${result?.hashOk ? "matches" : "does not match"}; signature ${result?.signatureOk ? "valid" : "invalid"}.`}
              </p>
            </div>
          </div>
          <dl className="panel mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 p-4 text-sm">
            <dt className="text-muted">Outcome</dt>
            <dd className="font-medium" style={{ color: OUTCOME_COLOR[receipt.outcome] }}>{OUTCOME_LABEL[receipt.outcome]}</dd>
            <dt className="text-muted">Amount</dt>
            <dd className="mono">{formatRupees(receipt.amountPaise)}</dd>
            <dt className="text-muted">Paid to</dt>
            <dd className="mono break-all">{receipt.payeeVpa}</dd>
            <dt className="text-muted">UTR</dt>
            <dd className="mono text-muted">{receipt.utr ?? "— no money moved"}</dd>
            <dt className="text-muted">Issued</dt>
            <dd className="text-muted">{new Date(receipt.issuedAt).toLocaleString("en-IN")}</dd>
            <dt className="text-muted">Receipt</dt>
            <dd className="mono text-xs text-muted">#{receipt.seq} · {receipt.id}</dd>
            <dt className="text-muted">Signed by</dt>
            <dd className="mono text-xs text-muted">{receipt.keyId}</dd>
          </dl>
          <ul className="mt-4 space-y-1 text-sm">
            {receipt.checks.map((c) => (
              <li key={c.layer} className="flex justify-between gap-3">
                <span className="text-muted">{c.layer}</span>
                <span className="mono text-xs">{c.code}</span>
              </li>
            ))}
          </ul>
          <Link to="/audit" className="mt-6 inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
            <ShieldCheck size={15} /> See the full audit trail
          </Link>
        </>
      )}
      <p className="mt-10 text-center text-xs text-faint">AgentBank · Kartik Upadhayay · simulated payments, no real money</p>
    </div>
  );
}
