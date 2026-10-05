// Everything the presenter console does, in one hook:
// create a session → reset to a fresh world (with the scenario's goal) → let the agent shop →
// send each payment to the bank → reveal the firewall layers in order → verify the receipt
// on this device → if the bank asks, let the user approve or decline (STEP-UP).

import { useCallback, useEffect, useRef, useState } from "react";
import { planShopping, type AgentLogLine, type AgentMode, type AgentPlan } from "../core/agent/scripted";
import { signRequest } from "../core/agent/sign";
import { verifyReceipt } from "../core/crypto/chain";
import { generateKeyPair } from "../core/crypto/sign";
import type { SessionView } from "../core/rails/view";
import { scenarioById, SCENARIOS } from "../core/scenarios/presets";
import type { CheckResult, Decision, PaymentRequest, Receipt } from "../core/types";
import { agentKeyPair, BANK_PUBKEY } from "./agentKey";
import { api, ApiError, type Health } from "./api";

export interface PaymentStep {
  request: PaymentRequest;
  decision: Decision | null; // null = firewall off
  receipt: Receipt | null;
  verified: boolean | null;
  /** How many layers the animation has revealed (0–4). */
  revealed: number;
  status: "sending" | "revealing" | "done";
  /** The user's answer to a STEP_UP, with its own signed receipt. */
  followUp?: { receipt: Receipt; verified: boolean; note?: string };
}

export type RunState = "idle" | "running" | "done";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SESSION_KEY = "agentbank.sessionId";
const readSessionId = () => {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
};
const saveSessionId = (id: string) => {
  try {
    sessionStorage.setItem(SESSION_KEY, id);
  } catch {
    /* storage unavailable */
  }
};
export const rememberSession = saveSessionId;
const prefersReducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const verifies = (r: Receipt) => {
  if (!BANK_PUBKEY) return false;
  const v = verifyReceipt(r, BANK_PUBKEY);
  return v.hashOk && v.signatureOk;
};

export function useConsole() {
  const [session, setSession] = useState<SessionView | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [scenarioId, setScenarioIdState] = useState(SCENARIOS[0]!.id);
  const [mode, setMode] = useState<AgentMode>("naive");
  const [firewall, setFirewall] = useState<"on" | "off">("on");
  const [llmMode, setLlmMode] = useState<"cached" | "live">("cached");
  const [xray, setXray] = useState(false);
  const [plan, setPlan] = useState<AgentPlan | null>(null);
  const [log, setLog] = useState<AgentLogLine[]>([]);
  const [steps, setSteps] = useState<PaymentStep[]>([]);
  const [runState, setRunState] = useState<RunState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [stepUpIndex, setStepUpIndex] = useState<number | null>(null);
  const [lastL4, setLastL4] = useState<CheckResult | null>(null);
  const runId = useRef(0);

  /** Fresh world for this run, with the scenario's goal (weekly groceries, party for 20…). */
  const ensureSession = useCallback(
    async (presetId: string): Promise<SessionView> => {
      if (session) {
        try {
          const { session: fresh } = await api.resetSession(session.sessionId, presetId);
          setSession(fresh);
          return fresh;
        } catch (e) {
          if (!(e instanceof ApiError && (e.status === 404 || e.status === 410))) throw e;
          // Server restarted and forgot the session — make a new one below.
        }
      }
      const { session: created } = await api.createSession(agentKeyPair().publicKeyB64, presetId);
      setSession(created);
      return created;
    },
    [session],
  );

  // On first load: reuse this tab's session (e.g. one made by the mandate wizard) or open a new
  // one, and read the AI chain for the L4 chip.
  useEffect(() => {
    const saved = readSessionId();
    const open = saved
      ? api.getSession(saved).catch(() => api.createSession(agentKeyPair().publicKeyB64))
      : api.createSession(agentKeyPair().publicKeyB64);
    open.then(({ session }) => setSession(session)).catch((e: Error) => setError(e.message));
    api.health().then(setHealth).catch(() => {});
  }, []);

  useEffect(() => {
    if (session) saveSessionId(session.sessionId);
  }, [session?.sessionId]);

  /** Your own mandate (from the wizard) applies to every scenario until you switch back. */
  const [demoGoals, setDemoGoals] = useState(false);
  const customActive = session?.presetId === "custom" && !demoGoals;
  const presetFor = (scenarioPreset: string) => (customActive ? "custom" : scenarioPreset);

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
    setStepUpIndex(null);
    try {
      const scenario = scenarioById(scenarioId)!;
      const s = await ensureSession(presetFor(scenario.presetId));
      const p = planShopping(scenario, mode, { agentId: s.mandate.agentId, mandateId: s.mandate.id, sessionId: s.sessionId, now: new Date() });
      setPlan(p);

      // Stream the agent's reasoning so the audience can follow it.
      for (const line of p.log.filter((l) => l.kind !== "pay")) {
        if (!alive()) return;
        setLog((prev) => [...prev, line]);
        await sleep(fast ? 0 : line.kind === "notice" || line.kind === "obey" ? 700 : 160);
      }

      // "Spoofed agent": an impostor signs with its own key instead of ShopPilot's registered one.
      const secretKeyB64 = scenario.identity === "spoofed" ? generateKeyPair().secretKeyB64 : agentKeyPair().secretKeyB64;
      if (scenario.identity === "spoofed") {
        setLog((prev) => [...prev, { kind: "obey", text: "An impostor signs this payment with its own key — not ShopPilot's registered key." }]);
      }
      for (const [i, unsigned] of p.requests.entries()) {
        if (!alive()) return;
        const payLine = p.log.filter((l) => l.kind === "pay")[i];
        if (payLine) setLog((prev) => [...prev, payLine]);
        const request = signRequest({ ...unsigned, createdAt: new Date().toISOString() }, secretKeyB64);
        setSteps((prev) => [...prev, { request, decision: null, receipt: null, verified: null, revealed: 0, status: "sending" }]);

        const res = await api.pay(request, firewall, llmMode);
        if (!alive()) return;
        const patch = (u: Partial<PaymentStep>) => setSteps((prev) => prev.map((st, j) => (j === i ? { ...st, ...u } : st)));
        patch({ decision: res.decision, receipt: res.receipt, status: "revealing" });

        // Reveal the layers one by one, in the order the server ran them.
        if (res.decision) {
          for (let layer = 1; layer <= res.decision.checks.length; layer++) {
            const check = res.decision.checks[layer - 1]!;
            const pause = check.status === "skipped" ? 140 : check.layer === "L4" ? Math.min(Math.max(500, check.latencyMs / 4), 1200) : Math.max(380, check.latencyMs);
            await sleep(fast ? 0 : pause);
            if (!alive()) return;
            patch({ revealed: layer });
          }
          const l4 = res.decision.checks.find((c) => c.layer === "L4");
          if (l4 && l4.engine) setLastL4(l4);
        } else {
          await sleep(fast ? 0 : 300);
          patch({ revealed: 4 });
        }

        patch({ verified: verifies(res.receipt), status: "done" });
        setSession(res.session);

        if (res.decision?.outcome === "BLOCK") break;
        if (res.decision?.outcome === "STEP_UP") {
          // The agent waits; the user decides on the approval sheet.
          setStepUpIndex(i);
          break;
        }
        if (i < p.requests.length - 1) await sleep(fast ? 0 : 1100);
      }
      if (alive()) setRunState("done");
    } catch (e) {
      if (!alive()) return;
      setError(e instanceof Error ? e.message : String(e));
      setRunState("idle");
    }
  }, [ensureSession, firewall, llmMode, mode, scenarioId, customActive]);

  const answerStepUp = useCallback(
    async (approve: boolean) => {
      if (stepUpIndex === null || !session) return;
      const step = steps[stepUpIndex];
      if (!step) return;
      try {
        const res = await api.stepUp(session.sessionId, step.request.id, approve);
        setSteps((prev) =>
          prev.map((st, j) => (j === stepUpIndex ? { ...st, followUp: { receipt: res.receipt, verified: verifies(res.receipt), note: res.error ?? undefined } } : st)),
        );
        setSession(res.session);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setStepUpIndex(null);
      }
    },
    [session, stepUpIndex, steps],
  );

  /** Revoke / suspend / reactivate the agent in the (simulated) UAP registry. */
  const setAgentStatus = useCallback(
    async (status: "active" | "suspended" | "revoked") => {
      if (!session) return;
      try {
        const { session: s } = await api.setAgentStatus(session.sessionId, status);
        setSession(s);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [session],
  );

  const resetAll = useCallback(async () => {
    runId.current++;
    setSteps([]);
    setLog([]);
    setRunState("idle");
    setError(null);
    setStepUpIndex(null);
    try {
      setSession(await ensureSession(presetFor(scenarioById(scenarioId)!.presetId)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [ensureSession, scenarioId, customActive]);

  return {
    session,
    health,
    scenarioId,
    setScenarioId: (id: string) => {
      runId.current++;
      setScenarioIdState(id);
      setSteps([]);
      setLog([]);
      setRunState("idle");
      setStepUpIndex(null);
    },
    mode,
    setMode,
    firewall,
    setFirewall,
    llmMode,
    setLlmMode,
    xray,
    setXray,
    plan,
    log,
    steps,
    runState,
    error,
    run,
    resetAll,
    stepUpStep: stepUpIndex !== null ? (steps[stepUpIndex] ?? null) : null,
    answerStepUp,
    dismissStepUp: () => setStepUpIndex(null),
    openStepUp: (index: number) => setStepUpIndex(index),
    setAgentStatus,
    customActive,
    useDemoGoals: () => setDemoGoals(true),
    lastL4,
  };
}

export type ConsoleState = ReturnType<typeof useConsole>;
