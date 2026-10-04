// Everything the presenter console does, in one hook:
// create a session → reset to a fresh world → let the agent shop → send each payment to the
// bank → reveal the firewall layers in order → verify the receipt on this device.

import { useCallback, useEffect, useRef, useState } from "react";
import { planShopping, type AgentLogLine, type AgentMode, type AgentPlan } from "../core/agent/scripted";
import { signRequest } from "../core/agent/sign";
import { verifyReceipt } from "../core/crypto/chain";
import type { SessionView } from "../core/rails/view";
import { scenarioById, SCENARIOS } from "../core/scenarios/presets";
import type { Decision, PaymentRequest, Receipt } from "../core/types";
import { agentKeyPair, BANK_PUBKEY } from "./agentKey";
import { api, ApiError } from "./api";

export interface PaymentStep {
  request: PaymentRequest;
  decision: Decision | null; // null = firewall off
  receipt: Receipt | null;
  verified: boolean | null;
  /** How many layers the animation has revealed (0–4). */
  revealed: number;
  status: "sending" | "revealing" | "done";
}

export type RunState = "idle" | "running" | "done";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const prefersReducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useConsole() {
  const [session, setSession] = useState<SessionView | null>(null);
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0]!.id);
  const [mode, setMode] = useState<AgentMode>("naive");
  const [firewall, setFirewall] = useState<"on" | "off">("on");
  const [xray, setXray] = useState(false);
  const [plan, setPlan] = useState<AgentPlan | null>(null);
  const [log, setLog] = useState<AgentLogLine[]>([]);
  const [steps, setSteps] = useState<PaymentStep[]>([]);
  const [runState, setRunState] = useState<RunState>("idle");
  const [error, setError] = useState<string | null>(null);
  const runId = useRef(0);

  const ensureSession = useCallback(async (): Promise<SessionView> => {
    if (session) {
      try {
        const { session: fresh } = await api.resetSession(session.sessionId);
        setSession(fresh);
        return fresh;
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) throw e;
        // Server restarted and forgot the session — make a new one below.
      }
    }
    const { session: created } = await api.createSession(agentKeyPair().publicKeyB64);
    setSession(created);
    return created;
  }, [session]);

  // Create a session on first load so the mandate and agent cards are filled in.
  useEffect(() => {
    api
      .createSession(agentKeyPair().publicKeyB64)
      .then(({ session }) => setSession(session))
      .catch((e: Error) => setError(e.message));
  }, []);

  // Preview the shop page whenever the scenario changes (before running).
  useEffect(() => {
    if (!session || runState === "running") return;
    const scenario = scenarioById(scenarioId)!;
    setPlan(planShopping(scenario, mode, { agentId: session.mandate.agentId, mandateId: session.mandate.id, sessionId: session.sessionId, now: new Date() }));
  }, [scenarioId, session?.sessionId]);

  const run = useCallback(async () => {
    const id = ++runId.current;
    const fast = prefersReducedMotion();
    const alive = () => runId.current === id;
    setRunState("running");
    setError(null);
    setSteps([]);
    setLog([]);
    try {
      const s = await ensureSession();
      const scenario = scenarioById(scenarioId)!;
      const p = planShopping(scenario, mode, { agentId: s.mandate.agentId, mandateId: s.mandate.id, sessionId: s.sessionId, now: new Date() });
      setPlan(p);

      // Stream the agent's reasoning so the audience can follow it.
      for (const line of p.log.filter((l) => l.kind !== "pay")) {
        if (!alive()) return;
        setLog((prev) => [...prev, line]);
        await sleep(fast ? 0 : line.kind === "notice" || line.kind === "obey" ? 700 : 160);
      }

      const { secretKeyB64 } = agentKeyPair();
      for (const [i, unsigned] of p.requests.entries()) {
        if (!alive()) return;
        const payLine = p.log.filter((l) => l.kind === "pay")[i];
        if (payLine) setLog((prev) => [...prev, payLine]);
        const request = signRequest({ ...unsigned, createdAt: new Date().toISOString() }, secretKeyB64);
        setSteps((prev) => [...prev, { request, decision: null, receipt: null, verified: null, revealed: 0, status: "sending" }]);

        const res = await api.pay(request, firewall);
        if (!alive()) return;
        const patch = (u: Partial<PaymentStep>) => setSteps((prev) => prev.map((st, j) => (j === i ? { ...st, ...u } : st)));
        patch({ decision: res.decision, receipt: res.receipt, status: "revealing" });

        // Reveal the layers one by one, in the order the server ran them.
        if (res.decision) {
          for (let layer = 1; layer <= res.decision.checks.length; layer++) {
            const check = res.decision.checks[layer - 1]!;
            await sleep(fast ? 0 : check.status === "skipped" ? 140 : Math.max(380, check.latencyMs));
            if (!alive()) return;
            patch({ revealed: layer });
          }
        } else {
          await sleep(fast ? 0 : 300);
          patch({ revealed: 4 });
        }

        const v = BANK_PUBKEY ? verifyReceipt(res.receipt, BANK_PUBKEY) : null;
        patch({ verified: v ? v.hashOk && v.signatureOk : false, status: "done" });
        setSession(res.session);

        if (res.decision?.outcome === "BLOCK") break;
        if (i < p.requests.length - 1) await sleep(fast ? 0 : 1100);
      }
      if (alive()) setRunState("done");
    } catch (e) {
      if (!alive()) return;
      setError(e instanceof Error ? e.message : String(e));
      setRunState("idle");
    }
  }, [ensureSession, firewall, mode, scenarioId]);

  const resetAll = useCallback(async () => {
    runId.current++;
    setSteps([]);
    setLog([]);
    setRunState("idle");
    setError(null);
    try {
      setSession(await ensureSession());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [ensureSession]);

  return {
    session,
    scenarioId,
    setScenarioId: (id: string) => {
      runId.current++;
      setScenarioId(id);
      setSteps([]);
      setLog([]);
      setRunState("idle");
    },
    mode,
    setMode,
    firewall,
    setFirewall,
    xray,
    setXray,
    plan,
    log,
    steps,
    runState,
    error,
    run,
    resetAll,
  };
}

export type ConsoleState = ReturnType<typeof useConsole>;
