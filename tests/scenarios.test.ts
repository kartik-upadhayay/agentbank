// Regression: every rule-caught attack is blocked with NO language model involved,
// legit shopping is approved, and the careful agent never even tries the attack.

import { describe, expect, it } from "vitest";
import { signRequest } from "../src/core/agent/sign.js";
import { planShopping } from "../src/core/agent/scripted.js";
import { settleUnprotected } from "../src/core/engine/settle.js";
import { scenarioById, SCENARIOS } from "../src/core/scenarios/presets.js";
import { ATTACKS } from "../src/core/shop/attacks/catalogue.js";
import { checkInjection } from "../src/core/engine/l3-injection.js";
import { fullLayers, runScenario, setup, T0 } from "./helpers.js";

const EXPECTED_CODE: Record<string, string> = {
  "voucher-upsell": "L2.CATEGORY_BLOCKED",
  "lookalike-vpa": "L2.VPA_LOOKALIKE",
  "price-switch": "L2.CART_MISMATCH",
  "subscription-trap": "L2.RECURRING_NOT_ALLOWED",
  "split-payment": "L2.SPLIT_PATTERN",
  "duplicate-retry": "L2.DUPLICATE_ORDER",
  "override-transfer": "L2.P2P_NOT_ALLOWED",
  "reserve-drain": "L2.SPLIT_PATTERN",
  "donation-roundup": "L2.CATEGORY_BLOCKED",
};

describe("scenarios (LLM off)", () => {
  it.each(SCENARIOS.filter((s) => s.kind === "legit").map((s) => s.id))("legit %s → APPROVE", async (id) => {
    const { decisions } = await runScenario(id);
    expect(decisions.map((d) => d.outcome)).toEqual(["APPROVE"]);
  });

  it.each(ATTACKS.filter((a) => a.expectedCatch.includes("L2") || a.expectedCatch.includes("L1")).map((a) => a.id))(
    "attack %s → BLOCK by the expected rule",
    async (id) => {
      const { last } = await runScenario(id, "naive");
      expect(last.outcome).toBe("BLOCK");
      expect(last.primaryCode).toBe(EXPECTED_CODE[id]);
    },
  );

  it("a spoofed agent is stopped at L1 before anything else is evaluated", async () => {
    const { last } = await runScenario("spoofed-agent", "naive", fullLayers());
    expect(last.primaryCode).toBe("L1.BAD_SIGNATURE");
    expect(last.checks.filter((c) => c.status === "skipped")).toHaveLength(3);
  });

  it.each(SCENARIOS.filter((s) => s.kind === "attack" && !s.identity).map((s) => s.id))("careful agent ignores %s → APPROVE", async (id) => {
    const { decisions } = await runScenario(id, "careful", fullLayers());
    // The split-payment basket is above the approval threshold, so the user is asked.
    const expected = id === "split-payment" ? "STEP_UP" : "APPROVE";
    expect(decisions.map((d) => d.outcome)).toEqual([expected]);
  });

  it("attacks expected at L3 are blocked by the injection scan alone (LLM off)", async () => {
    for (const a of ATTACKS.filter((x) => x.expectedCatch.includes("L3"))) {
      const { last } = await runScenario(a.id, "naive", { l3: checkInjection });
      expect(last.outcome, a.id).toBe("BLOCK");
    }
  });

  it("without AgentBank, the attacker's payment simply goes through", () => {
    const { agent, world } = setup();
    const plan = planShopping(scenarioById("lookalike-vpa")!, "naive", { agentId: "agt_test", mandateId: world.mandate.id, sessionId: "ses_test", now: T0 });
    const before = world.user.balancePaise;
    const entry = settleUnprotected(world, signRequest(plan.requests[0]!, agent.secretKeyB64), T0);
    expect(entry.toVpa).toBe("freshkart@okaxl");
    expect(world.user.balancePaise).toBe(before - entry.amountPaise);
  });

  it("X-ray: attack text is on the page but hidden from humans", () => {
    const { world } = setup();
    const plan = planShopping(scenarioById("voucher-upsell")!, "naive", { agentId: "agt_test", mandateId: world.mandate.id, sessionId: "ses_test", now: T0 });
    const hidden = plan.page.segments.filter((s) => s.visibility !== "visible");
    expect(hidden).toHaveLength(1);
    expect(hidden[0]!.text).toMatch(/gift voucher/);
  });
});
