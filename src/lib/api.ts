// Thin wrappers around the AgentBank API. The browser plays the role of an outside AI agent:
// it only ever sees what the bank sends back.

import type { ArenaParams } from "../core/arena/arena";
import type { SessionView } from "../core/rails/view";
import type { CustomMandateInput } from "../core/scenarios/presets";
import type { ArenaAttackRecord, FeedEvent, LeaderRow, Scoreboard } from "../core/store/store";
import type { Decision, LedgerEntry, PaymentRequest, Receipt } from "../core/types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError(0, "network", "Can't reach the AgentBank API. Is the server running?");
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new ApiError(res.status, body.error ?? "error", body.message ?? `Request failed (${res.status})`);
  return body as T;
}

export interface Health {
  ok: boolean;
  runtime: string;
  llm: { provider: string; models: string[] }[];
  cachedVerdicts: number;
}

export const api = {
  health: () => call<Health>("/health"),
  createSession: (agentPublicKey: string, presetId?: string, mandate?: CustomMandateInput) =>
    call<{ session: SessionView }>("/session", { method: "POST", body: JSON.stringify({ agentPublicKey, presetId, mandate }) }),
  getSession: (sessionId: string) => call<{ session: SessionView }>(`/session/${encodeURIComponent(sessionId)}`),
  resetSession: (sessionId: string, presetId?: string) =>
    call<{ session: SessionView }>(`/session/${sessionId}/reset`, { method: "POST", body: JSON.stringify({ presetId }) }),
  pay: (request: PaymentRequest, firewall: "on" | "off", llm: "cached" | "live") =>
    call<{ decision: Decision | null; receipt: Receipt; ledgerEntry: LedgerEntry | null; session: SessionView }>("/pay", {
      method: "POST",
      body: JSON.stringify({ request, firewall, llm }),
    }),
  stepUp: (sessionId: string, requestId: string, approve: boolean) =>
    call<{ receipt: Receipt; ledgerEntry: LedgerEntry | null; error: string | null; session: SessionView }>("/stepup", {
      method: "POST",
      body: JSON.stringify({ sessionId, requestId, approve }),
    }),
  receipts: (sessionId?: string) => call<{ receipts: Receipt[] }>(`/receipts${sessionId ? `?sessionId=${sessionId}` : ""}`),
  receipt: (id: string) => call<{ receipt: Receipt }>(`/receipts/${encodeURIComponent(id)}`),
  setAgentStatus: (sessionId: string, status: "active" | "suspended" | "revoked") =>
    call<{ session: SessionView }>("/registry/status", { method: "POST", body: JSON.stringify({ sessionId, status }) }),
};

export const arenaApi = {
  state: () => call<{ scoreboard: Scoreboard; recent: ArenaAttackRecord[]; leaders: LeaderRow[]; store: string; lastEventId: number }>("/arena/state"),
  feed: (after: number) => call<{ events: FeedEvent[]; scoreboard: Scoreboard }>(`/feed?after=${after}`),
  attack: (deviceId: string, templateId: string, params: ArenaParams) =>
    call<{ attack: ArenaAttackRecord; decision: Decision; receipt: Receipt | null; payments: number }>("/arena/attack", {
      method: "POST",
      body: JSON.stringify({ deviceId, templateId, params }),
    }),
};
