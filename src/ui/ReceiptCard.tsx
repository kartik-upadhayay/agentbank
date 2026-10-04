// The bank's signed receipt. The signature is checked here, in this browser, against the bank's
// public key — so the audience doesn't have to trust the server's word.

import { CircleCheck, CircleX, Link2 } from "lucide-react";
import type { Receipt } from "../core/types";
import { MonoId, OUTCOME_COLOR, OUTCOME_LABEL, Panel, Rupee } from "./primitives";

export function ReceiptCard({ receipt, verified }: { receipt: Receipt; verified: boolean | null }) {
  return (
    <Panel title="Signed receipt" action={<span className="mono text-xs text-muted">#{receipt.seq}</span>}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted">Receipt</dt>
        <dd className="text-right"><MonoId value={receipt.id} chars={16} /></dd>
        <dt className="text-muted">Outcome</dt>
        <dd className="text-right font-medium" style={{ color: OUTCOME_COLOR[receipt.outcome] }}>{OUTCOME_LABEL[receipt.outcome]}</dd>
        <dt className="text-muted">Amount</dt>
        <dd className="text-right"><Rupee paise={receipt.amountPaise} /></dd>
        <dt className="text-muted">UTR</dt>
        <dd className="mono text-right text-muted">{receipt.utr ?? "— no money moved"}</dd>
        <dt className="text-muted">Hash</dt>
        <dd className="mono truncate text-right text-muted" title={receipt.hash}>{receipt.hash.slice(0, 20)}…</dd>
        <dt className="flex items-center gap-1 text-muted"><Link2 size={13} /> Previous</dt>
        <dd className="mono truncate text-right text-faint" title={receipt.prevHash}>{receipt.prevHash.slice(0, 20)}…</dd>
        <dt className="text-muted">Signed by</dt>
        <dd className="mono text-right text-muted">{receipt.keyId}</dd>
      </dl>
      <div
        className={`mt-3 flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
          verified ? "border-approve/40 text-approve" : verified === false ? "border-block/40 text-block" : "border-rule text-muted"
        }`}
      >
        {verified ? <CircleCheck size={16} /> : verified === false ? <CircleX size={16} /> : null}
        {verified === null ? "Verifying signature…" : verified ? "Signature verified on this device" : "Signature could not be verified"}
      </div>
    </Panel>
  );
}
