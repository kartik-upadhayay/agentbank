// Issue a bank-signed receipt and append it to the hash chain. Used by /pay and /stepup.

import { buildReceipt } from "../src/core/crypto/chain.js";
import { newId } from "../src/core/ids.js";
import type { Decision, LedgerEntry, PaymentRequest, Receipt, ReceiptOutcome } from "../src/core/types.js";
import { bankKey, getStore } from "./deps.js";

export function issueReceipt(input: {
  req: PaymentRequest;
  outcome: ReceiptOutcome;
  decision: Decision | null;
  entry: LedgerEntry | null;
  now: Date;
}): Promise<Receipt> {
  const { req, outcome, decision, entry, now } = input;
  const bank = bankKey();
  return getStore().appendReceipt((head) =>
    buildReceipt(
      {
        id: newId("rcp"),
        sessionId: req.sessionId,
        decisionId: decision?.id ?? null,
        requestId: req.id,
        outcome,
        amountPaise: req.amountPaise,
        payeeVpa: req.payee.vpa,
        agentId: req.agentId,
        mandateId: req.mandateId,
        checks: decision ? decision.checks.map(({ layer, status, code }) => ({ layer, status, code })) : [],
        ...(entry ? { utr: entry.utr } : {}),
        issuedAt: now.toISOString(),
      },
      head,
      bank,
    ),
  );
}
