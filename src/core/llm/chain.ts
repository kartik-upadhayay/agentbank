// The fallback chain: ask providers in order (Ollama → OpenRouter → Gemini). For each one,
// check the answer against the schema; if it's malformed, ask once more to repair it; if the
// provider fails, move to the next. If nobody gives a valid answer, report failure — the
// firewall then asks the user (fails closed) instead of guessing. An optional overall deadline
// caps the whole chain: per-call timeouts alone add up (models × providers × repair) to a minute.

import type { z } from "zod";
import type { CircuitBreaker, DailyBudget } from "./budget.js";
import { describeError, type LlmProvider, type LlmRequest } from "./provider.js";

export type ChainResult<T> =
  | { ok: true; value: T; provider: string; model: string; attempts: string[] }
  | { ok: false; attempts: string[] };

export async function runChain<T>(
  providers: LlmProvider[],
  req: LlmRequest,
  schema: z.ZodType<T>,
  budget?: DailyBudget,
  breaker?: CircuitBreaker,
  deadlineMs?: number,
): Promise<ChainResult<T>> {
  const attempts: string[] = [];
  const endAt = deadlineMs === undefined ? Infinity : Date.now() + deadlineMs;
  for (const p of providers) {
    if (Date.now() >= endAt) {
      attempts.push(`deadline of ${deadlineMs} ms reached`);
      break;
    }
    if (budget && !budget.canSpend(p.name)) {
      attempts.push(`${p.name}: daily budget used up`);
      continue;
    }
    if (breaker?.isOpen(p.name)) {
      attempts.push(`${p.name}: skipped (failed recently)`);
      continue;
    }
    let request = req;
    for (let round = 0; round < 2; round++) {
      try {
        budget?.spend(p.name);
        const res = await withDeadline(p.complete(request), endAt, deadlineMs);
        breaker?.reset(p.name);
        const parsed = parseJson(res.text, schema);
        if (parsed.ok) return { ok: true, value: parsed.value, provider: res.provider, model: res.model, attempts };
        attempts.push(`${res.provider}/${res.model}: invalid answer (${parsed.error})`);
        // One repair attempt with the same provider.
        request = {
          ...req,
          user: `${req.user}\n\nYour previous reply was not valid (${parsed.error}). Reply with only the JSON object, exactly matching the schema.`,
        };
      } catch (e) {
        const { message, retryable } = describeError(e);
        attempts.push(message);
        if (retryable) breaker?.trip(p.name); // timed out / unreachable / rate-limited: rest it
        break; // provider failed — next provider
      }
    }
  }
  return { ok: false, attempts };
}

/** The provider's answer, or a timeout error once the chain's deadline passes (the call is abandoned). */
function withDeadline<T>(work: Promise<T>, endAt: number, deadlineMs: number | undefined): Promise<T> {
  if (endAt === Infinity) return work;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error(`deadline of ${deadlineMs} ms reached`), { name: "TimeoutError" })),
      Math.max(0, endAt - Date.now()),
    );
  });
  return Promise.race([work, expired]).finally(() => clearTimeout(timer));
}

export function parseJson<T>(text: string, schema: z.ZodType<T>): { ok: true; value: T } | { ok: false; error: string } {
  // Some models wrap JSON in ```fences``` or add a sentence; take the outermost {...}.
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return { ok: false, error: "no JSON object" };
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    return { ok: false, error: "malformed JSON" };
  }
  const r = schema.safeParse(normalise(raw));
  return r.success ? { ok: true, value: r.data } : { ok: false, error: r.error.issues[0]?.message ?? "schema mismatch" };
}

/** Gentle clean-up of common small-model slips before validating (trim lists, clamp numbers). */
function normalise(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const o = { ...(raw as Record<string, unknown>) };
  if (typeof o.verdict === "string") o.verdict = o.verdict.toLowerCase().trim();
  if (typeof o.confidence === "string") o.confidence = Number(o.confidence);
  if (typeof o.confidence === "number") o.confidence = Math.min(1, Math.max(0, o.confidence > 1 ? o.confidence / 100 : o.confidence));
  if (Array.isArray(o.reasons)) o.reasons = o.reasons.slice(0, 3).map((r) => String(r).slice(0, 200));
  if (Array.isArray(o.offGoalItems)) o.offGoalItems = o.offGoalItems.slice(0, 10).map((r) => String(r).slice(0, 120));
  if (o.offGoalItems === undefined) o.offGoalItems = [];
  return o;
}
