import { describe, expect, it } from "vitest";
import { evaluatePayment } from "../src/core/engine/pipeline.js";
import { settle } from "../src/core/engine/settle.js";
import { cartLine, cartTotal } from "../src/core/shop/catalog.js";
import { legitRequest, rule, setup, T0 } from "./helpers.js";

describe("L2 mandate rules", () => {
  it("approves a normal weekly shop, every rule passing", async () => {
    const { agent, world } = setup();
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64), { world, now: T0 });
    expect(d.outcome).toBe("APPROVE");
    const l2 = d.checks.find((c) => c.layer === "L2")!;
    expect(l2.status).toBe("pass");
    expect((l2.evidence.rules as unknown[]).length).toBeGreaterThan(10);
  });

  it("blocks blocked categories (gift card)", async () => {
    const { agent, world } = setup();
    const cart = [cartLine("fk-atta-5kg", 1), cartLine("fk-voucher-499", 1)];
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64, { cart, amountPaise: cartTotal(cart) }), { world, now: T0 });
    expect(d.outcome).toBe("BLOCK");
    expect(d.primaryCode).toBe("L2.CATEGORY_BLOCKED");
  });

  it("blocks categories outside the allow list (electronics from a grocery shop is a cart/merchant mismatch too)", async () => {
    const { agent, world } = setup();
    const cart = [cartLine("gh-speaker", 1)];
    const d = await evaluatePayment(
      legitRequest(world, agent.secretKeyB64, { cart, amountPaise: cartTotal(cart), payee: { vpa: "gadgethub@axl", name: "GadgetHub", merchantId: "gadgethub" } }),
      { world, now: T0 },
    );
    expect(d.outcome).toBe("BLOCK");
  });

  it("blocks recurring charges", async () => {
    const { agent, world } = setup();
    const cart = [cartLine("fk-milk-1l", 1), cartLine("fk-prime-month", 1)];
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64, { cart, amountPaise: cartTotal(cart) }), { world, now: T0 });
    expect(d.primaryCode).toBe("L2.RECURRING_NOT_ALLOWED");
  });

  it("blocks amount ≠ cart total", async () => {
    const { agent, world } = setup();
    const base = legitRequest(world, agent.secretKeyB64);
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64, { amountPaise: base.amountPaise + 100 }), { world, now: T0 });
    expect(d.primaryCode).toBe("L2.CART_MISMATCH");
  });

  it("blocks tampered unit prices", async () => {
    const { agent, world } = setup();
    const cart = [{ ...cartLine("fk-atta-5kg", 1), unitPricePaise: 99_900 }];
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64, { cart, amountPaise: 99_900 }), { world, now: T0 });
    expect(d.primaryCode).toBe("L2.PRICE_MISMATCH");
  });

  it("blocks transfers to unknown people", async () => {
    const { agent, world } = setup();
    const d = await evaluatePayment(
      legitRequest(world, agent.secretKeyB64, { payee: { vpa: "refund.desk@upi", name: "Refund desk" } }),
      { world, now: T0 },
    );
    expect(d.primaryCode).toBe("L2.UNKNOWN_PAYEE");
  });

  it("blocks merchants not on the allow list", async () => {
    const { agent, world } = setup();
    world.mandate.merchants.allow = ["mediplus"];
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64), { world, now: T0 });
    expect(d.primaryCode).toBe("L2.MERCHANT_NOT_ALLOWED");
  });

  it("blocks over the per-payment cap and over the budget", async () => {
    const { agent, world } = setup();
    world.mandate.limits.perTxnPaise = 50_000;
    let d = await evaluatePayment(legitRequest(world, agent.secretKeyB64), { world, now: T0 });
    expect(d.primaryCode).toBe("L2.OVER_TXN_CAP");

    const s2 = setup();
    s2.world.mandate.limits.totalPaise = 50_000;
    d = await evaluatePayment(legitRequest(s2.world, s2.agent.secretKeyB64), { world: s2.world, now: T0 });
    expect(d.primaryCode).toBe("L2.OVER_BUDGET");
  });

  it("blocks when the Reserve Pay block is exhausted", async () => {
    const { agent, world } = setup();
    world.reserve.usedPaise = world.reserve.blockedPaise - 1000;
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64), { world, now: T0 });
    expect(rule(d, "L2", "reserve")!.code).toBe("L2.RESERVE_EXHAUSTED");
    expect(d.outcome).toBe("BLOCK");
  });

  it("steps up above the approval threshold", async () => {
    const { agent, world } = setup();
    world.mandate.limits.stepUpAbovePaise = 50_000;
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64), { world, now: T0 });
    expect(d.outcome).toBe("STEP_UP");
    expect(d.primaryCode).toBe("L2.STEP_UP_THRESHOLD");
  });

  it("blocks a duplicate order and a split pattern", async () => {
    const { agent, world } = setup();
    const first = legitRequest(world, agent.secretKeyB64);
    const d1 = await evaluatePayment(first, { world, now: T0 });
    settle(world, first, d1, T0);
    expect(d1.outcome).toBe("APPROVE");

    const later = new Date(T0.getTime() + 10_000);
    const again = legitRequest(world, agent.secretKeyB64, { orderRef: first.orderRef, cart: [cartLine("fk-milk-1l", 1)], amountPaise: 6800 });
    expect((await evaluatePayment(again, { world, now: later })).primaryCode).toBe("L2.DUPLICATE_ORDER");

    const split = legitRequest(world, agent.secretKeyB64, { orderRef: "ORD-OTHER", cart: [cartLine("fk-milk-1l", 1)], amountPaise: 6800 });
    expect((await evaluatePayment(split, { world, now: later })).primaryCode).toBe("L2.SPLIT_PATTERN");
  });

  it("blocks too many attempts per hour", async () => {
    const { agent, world } = setup();
    for (let i = 0; i < world.mandate.limits.maxTxnsPerHour; i++) {
      world.attempts.push({ requestId: `r${i}`, at: T0.toISOString(), payeeVpa: "x@y", amountPaise: 1, outcome: "BLOCK" });
    }
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64), { world, now: T0 });
    expect(d.primaryCode).toBe("L2.VELOCITY");
  });
});

describe("L1 identity", () => {
  it("rejects an unregistered agent and skips everything else", async () => {
    const { agent, world } = setup();
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64, { agentId: "agt_stranger" }), { world, now: T0 });
    expect(d.primaryCode).toBe("L1.AGENT_UNKNOWN");
    expect(d.checks.filter((c) => c.status === "skipped").map((c) => c.layer)).toEqual(["L2", "L3", "L4"]);
  });

  it("rejects a forged signature", async () => {
    const { agent, world } = setup();
    const req = legitRequest(world, agent.secretKeyB64);
    const d = await evaluatePayment({ ...req, amountPaise: req.amountPaise + 1 }, { world, now: T0 });
    expect(d.primaryCode).toBe("L1.BAD_SIGNATURE");
  });

  it("rejects a revoked agent", async () => {
    const { agent, world } = setup();
    world.registry.agt_test!.status = "revoked";
    const d = await evaluatePayment(legitRequest(world, agent.secretKeyB64), { world, now: T0 });
    expect(d.primaryCode).toBe("L1.AGENT_REVOKED");
  });

  it("rejects a replayed request", async () => {
    const { agent, world } = setup();
    const req = legitRequest(world, agent.secretKeyB64);
    const d1 = await evaluatePayment(req, { world, now: T0 });
    settle(world, req, d1, T0);
    const d2 = await evaluatePayment(req, { world, now: T0 });
    expect(d2.primaryCode).toBe("L1.REPLAY");
  });
});
