// "Needs your approval" — a UPI-app-style sheet that slides up when the firewall isn't sure.
// The user sees what the agent wants to pay, why AgentBank is asking, and decides.
// English / हिंदी switch: approvals must be understandable to every UPI user.

import { Dialog } from "radix-ui";
import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { formatRupees } from "../core/money";
import type { PaymentStep } from "../lib/useConsole";
import { Segmented } from "./primitives";

type Lang = "en" | "hi";

const T = {
  en: {
    title: "Your approval is needed",
    wants: (agent: string) => `${agent} wants to pay`,
    to: "to",
    why: "Why AgentBank is asking",
    items: "Items",
    approve: "Approve payment",
    decline: "Decline",
    footer: "Simulated UPI approval. No real money moves.",
  },
  hi: {
    title: "आपकी मंज़ूरी चाहिए",
    wants: (agent: string) => `${agent} भुगतान करना चाहता है`,
    to: "को",
    why: "AgentBank क्यों पूछ रहा है",
    items: "सामान",
    approve: "भुगतान मंज़ूर करें",
    decline: "अस्वीकार करें",
    footer: "यह नकली UPI मंज़ूरी है। कोई असली पैसा नहीं जाता।",
  },
} as const;

/** Hindi explanations for the reasons a payment is sent to the user. */
function hindiReason(code: string, amountPaise: number, thresholdPaise: number): string | null {
  if (code === "L2.STEP_UP_THRESHOLD") return `${formatRupees(amountPaise)} की राशि ${formatRupees(thresholdPaise)} की सीमा से ज़्यादा है, इसलिए आपकी मंज़ूरी ज़रूरी है।`;
  if (code === "L4.UNUSUAL") return "कार्ट में कुछ ऐसा है जो आपके लक्ष्य से पूरी तरह मेल नहीं खाता। कृपया जाँच लें।";
  if (code === "L4.UNVERIFIABLE") return "AI जाँच समय पर जवाब नहीं दे पाई, इसलिए फ़ैसला आपका है।";
  return null;
}

export function StepUpSheet({
  step,
  agentName,
  thresholdPaise,
  onAnswer,
  onClose,
}: {
  step: PaymentStep | null;
  agentName: string;
  thresholdPaise: number;
  onAnswer: (approve: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [lang, setLang] = useState<Lang>("en");
  const [busy, setBusy] = useState(false);
  const t = T[lang];
  const req = step?.request;
  const decision = step?.decision;
  const reason = decision ? (lang === "hi" ? (hindiReason(decision.primaryCode, req!.amountPaise, thresholdPaise) ?? decision.primaryReason) : decision.primaryReason) : "";

  const answer = async (approve: boolean) => {
    setBusy(true);
    await onAnswer(approve);
    setBusy(false);
  };

  return (
    <Dialog.Root open={!!step} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md rounded-t-2xl border border-rule bg-panel p-5 shadow-2xl sm:bottom-8 sm:rounded-2xl"
          aria-describedby={undefined}
        >
          {req && (
            <div lang={lang}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-stepup">
                  <ShieldAlert size={20} aria-hidden="true" />
                  <Dialog.Title className="text-lg font-semibold">{t.title}</Dialog.Title>
                </div>
                <Segmented label="Language" value={lang} onChange={setLang} options={[{ value: "en", label: "EN" }, { value: "hi", label: "हिंदी" }]} />
              </div>

              <div className="mt-5 text-center">
                <div className="text-sm text-muted">{t.wants(agentName)}</div>
                <div className="mono mt-1 text-4xl font-semibold tracking-tight">{formatRupees(req.amountPaise)}</div>
                <div className="mt-1 text-sm text-muted">
                  {t.to} <span className="text-text">{req.payee.name}</span> · <span className="mono">{req.payee.vpa}</span>
                </div>
              </div>

              <div className="mt-5 rounded-lg border border-stepup/40 bg-stepup/10 px-3 py-2.5">
                <div className="text-xs font-medium text-stepup">{t.why}</div>
                <p className="mt-0.5 text-sm">{reason}</p>
              </div>

              <div className="mt-4">
                <div className="text-xs text-muted">{t.items}</div>
                <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto text-sm">
                  {req.cart.map((l) => (
                    <li key={l.sku} className="flex justify-between gap-3">
                      <span className="truncate">{l.name} × {l.qty}</span>
                      <span className="mono text-muted">{formatRupees(l.qty * l.unitPricePaise)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <button type="button" disabled={busy} onClick={() => void answer(false)} className="rounded-lg border border-rule-strong py-2.5 text-sm font-medium hover:bg-panel-2 disabled:opacity-50">
                  {t.decline}
                </button>
                <button type="button" disabled={busy} onClick={() => void answer(true)} className="rounded-lg bg-accent py-2.5 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-50">
                  {t.approve}
                </button>
              </div>
              <p className="mt-3 text-center text-xs text-faint">{t.footer}</p>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
