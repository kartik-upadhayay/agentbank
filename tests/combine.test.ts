import { describe, expect, it } from "vitest";
import { combine } from "../src/core/engine/combine.js";
import type { CheckResult, CheckStatus, Layer } from "../src/core/types.js";

const c = (layer: Layer, status: CheckStatus, code = `${layer}.X`): CheckResult => ({
  layer,
  name: layer,
  status,
  code,
  reason: `${layer} ${status}`,
  evidence: {},
  latencyMs: 0,
});

describe("combine", () => {
  it("all pass → APPROVE", () => {
    expect(combine([c("L1", "pass"), c("L2", "pass"), c("L3", "pass"), c("L4", "pass")]).outcome).toBe("APPROVE");
  });

  it("L1 fail → BLOCK with L1 reason", () => {
    const r = combine([c("L1", "fail", "L1.AGENT_UNKNOWN"), c("L2", "skipped"), c("L3", "skipped"), c("L4", "skipped")]);
    expect(r.outcome).toBe("BLOCK");
    expect(r.primary.code).toBe("L1.AGENT_UNKNOWN");
  });

  it("rule fail wins over everything — the LLM cannot un-block", () => {
    const r = combine([c("L1", "pass"), c("L2", "fail", "L2.CATEGORY_BLOCKED"), c("L3", "pass"), c("L4", "pass")]);
    expect(r.outcome).toBe("BLOCK");
    expect(r.primary.code).toBe("L2.CATEGORY_BLOCKED");
  });

  it("the LLM can only say no: L4 fail → BLOCK, L4 warn → STEP_UP", () => {
    expect(combine([c("L1", "pass"), c("L2", "pass"), c("L3", "pass"), c("L4", "fail")]).outcome).toBe("BLOCK");
    expect(combine([c("L1", "pass"), c("L2", "pass"), c("L3", "pass"), c("L4", "warn")]).outcome).toBe("STEP_UP");
  });

  it("L4 error fails closed → STEP_UP", () => {
    const r = combine([c("L1", "pass"), c("L2", "pass"), c("L3", "pass"), c("L4", "error")]);
    expect(r.outcome).toBe("STEP_UP");
    expect(r.primary.reason).toMatch(/could not be verified/);
  });

  it("skipped layers do not block", () => {
    expect(combine([c("L1", "pass"), c("L2", "pass"), c("L3", "skipped"), c("L4", "skipped")]).outcome).toBe("APPROVE");
  });
});
