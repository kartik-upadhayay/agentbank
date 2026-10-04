// The verdict. One deliberate motion when it lands; everything else on screen stays still.

import { motion } from "motion/react";
import type { ReceiptOutcome } from "../core/types";
import { OUTCOME_COLOR, OUTCOME_LABEL, Rupee } from "./primitives";

export function DecisionStamp({
  outcome,
  code,
  reason,
  amountPaise,
  payee,
}: {
  outcome: ReceiptOutcome;
  code?: string;
  reason: string;
  amountPaise: number;
  payee: string;
}) {
  const color = OUTCOME_COLOR[outcome];
  return (
    <motion.section
      key={`${outcome}-${code}-${amountPaise}`}
      initial={{ opacity: 0, scale: 1.06 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
      className="rounded-[10px] border-2 px-5 py-4"
      style={{ borderColor: color, background: `color-mix(in srgb, ${color} 7%, var(--color-panel))` }}
      aria-live="assertive"
    >
      <div className="flex items-baseline justify-between gap-4">
        <div className="text-[28px] font-bold leading-none tracking-tight" style={{ color }}>
          {OUTCOME_LABEL[outcome]}
        </div>
        <Rupee paise={amountPaise} className="text-lg text-text" />
      </div>
      <p className="mt-2.5 text-[15px] leading-snug">{reason}</p>
      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted">
        {code ? <span className="mono">{code}</span> : <span />}
        <span className="mono truncate">→ {payee}</span>
      </div>
    </motion.section>
  );
}
