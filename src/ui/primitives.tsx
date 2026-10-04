// Small shared UI pieces: ids, money, status pills, toggles, panels.

import { Switch } from "radix-ui";
import type { ReactNode } from "react";
import { formatRupees } from "../core/money";
import type { CheckStatus, ReceiptOutcome } from "../core/types";

export function MonoId({ value, chars = 10, className = "" }: { value: string; chars?: number; className?: string }) {
  const short = value.length > chars + 4 ? `${value.slice(0, chars)}…` : value;
  return (
    <span className={`mono text-[0.85em] text-muted ${className}`} title={value}>
      {short}
    </span>
  );
}

export function Rupee({ paise, className = "" }: { paise: number; className?: string }) {
  return <span className={`mono ${className}`}>{formatRupees(paise)}</span>;
}

const STATUS_STYLE: Record<CheckStatus | "pending", string> = {
  pass: "text-approve border-approve/40 bg-approve/10",
  warn: "text-stepup border-stepup/40 bg-stepup/10",
  fail: "text-block border-block/40 bg-block/10",
  error: "text-stepup border-stepup/40 bg-stepup/10",
  skipped: "text-faint border-rule bg-transparent",
  pending: "text-faint border-rule bg-transparent",
};

const STATUS_LABEL: Record<CheckStatus | "pending", string> = {
  pass: "Pass",
  warn: "Warn",
  fail: "Fail",
  error: "Error",
  skipped: "Skipped",
  pending: "Waiting",
};

export function StatusPill({ status }: { status: CheckStatus | "pending" }) {
  return (
    <span className={`inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export const OUTCOME_COLOR: Record<ReceiptOutcome, string> = {
  APPROVE: "var(--color-approve)",
  STEP_UP_APPROVED: "var(--color-approve)",
  BLOCK: "var(--color-block)",
  STEP_UP_REJECTED: "var(--color-block)",
  UNPROTECTED: "var(--color-block)",
  STEP_UP: "var(--color-stepup)",
};

export const OUTCOME_LABEL: Record<ReceiptOutcome, string> = {
  APPROVE: "Approved",
  BLOCK: "Blocked",
  STEP_UP: "Needs your approval",
  STEP_UP_APPROVED: "Approved by you",
  STEP_UP_REJECTED: "Rejected by you",
  UNPROTECTED: "Paid with no checks",
};

export function Panel({ title, action, children, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-rule px-4 py-2.5">
          {title && <h2 className="heading">{title}</h2>}
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
  tone = "accent",
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
  tone?: "accent" | "danger";
}) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-2.5 text-sm ${disabled ? "opacity-50" : ""}`}>
      <Switch.Root
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className={`relative h-5 w-9 shrink-0 rounded-full border border-rule-strong transition-colors ${
          checked ? (tone === "danger" ? "bg-block/80" : "bg-accent/80") : "bg-panel-2"
        }`}
      >
        <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-text transition-transform data-[state=checked]:translate-x-[17px]" />
      </Switch.Root>
      <span>{label}</span>
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-rule bg-panel-2 p-0.5 text-sm">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={`rounded px-3 py-1 transition-colors disabled:opacity-50 ${
            value === o.value ? "bg-rule-strong text-text" : "text-muted hover:text-text"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
