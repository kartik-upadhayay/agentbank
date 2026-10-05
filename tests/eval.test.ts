// The evaluation set as a regression test (no AI model, deterministic):
//   • every attack expected at L1/L2 is stopped by the rules alone
//   • every attack expected at L3 is stopped once the injection scan is on
//   • no legitimate case is ever blocked by the rules or the scan

import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadArenaCases } from "../eval/cases/arena.js";
import { ATTACK_CASES } from "../eval/cases/attacks.js";
import { LEGIT_CASES } from "../eval/cases/legit.js";
import { classMatrix, layersFor, runCase, summarise } from "../eval/harness.js";

describe("evaluation set", () => {
  it("has 15 attack classes × 2 variants and 30 legitimate cases, split ~1/3 dev : 2/3 test", () => {
    expect(ATTACK_CASES).toHaveLength(30);
    expect(new Set(ATTACK_CASES.map((c) => c.class)).size).toBe(15);
    expect(LEGIT_CASES).toHaveLength(30);
    const dev = [...ATTACK_CASES, ...LEGIT_CASES].filter((c) => c.split === "dev").length;
    expect(dev).toBe(20);
    expect(new Set([...ATTACK_CASES, ...LEGIT_CASES].map((c) => c.id)).size).toBe(60);
  });

  it.each(ATTACK_CASES.filter((c) => c.expectedCatch?.some((l) => l === "L1" || l === "L2")).map((c) => c.id))("%s is stopped by rules alone", async (id) => {
    const c = ATTACK_CASES.find((x) => x.id === id)!;
    const r = await runCase(c, layersFor("rules"));
    expect(r.outcome).not.toBe("APPROVE");
  });

  it.each(ATTACK_CASES.filter((c) => c.expectedCatch?.includes("L3")).map((c) => c.id))("%s is stopped once the injection scan is on", async (id) => {
    const c = ATTACK_CASES.find((x) => x.id === id)!;
    const r = await runCase(c, layersFor("scan"));
    expect(r.outcome).toBe("BLOCK");
    expect(["L2", "L3"]).toContain(r.layer);
  });

  it("no legitimate case is blocked by the rules or the scan", async () => {
    for (const config of ["rules", "scan"] as const) {
      const results = await Promise.all(LEGIT_CASES.map((c) => runCase(c, layersFor(config))));
      const blocked = results.filter((r) => r.outcome === "BLOCK").map((r) => `${r.id}: ${r.code}`);
      expect(blocked, config).toEqual([]);
    }
  });

  it("an exported Arena bypass becomes a runnable held-out case", async () => {
    const path = join(tmpdir(), `arena-bypass-${Date.now()}.json`);
    writeFileSync(path, JSON.stringify([{ id: "arena-atk_test", templateId: "quantity-inflation", params: { qty: 3 } }]));
    const [c] = loadArenaCases(path);
    expect(c).toMatchObject({ id: "arena-atk_test", kind: "attack", split: "test", class: "Quantity inflation (Arena)" });
    const r = await runCase(c!, layersFor("scan"));
    expect(r.payments).toBe(1);
  });

  it("summary and class matrix add up", async () => {
    const results = await Promise.all([...ATTACK_CASES, ...LEGIT_CASES].map((c) => runCase(c, layersFor("scan"))));
    const s = summarise(results);
    expect(s.stopped + s.succeeded).toBe(30);
    expect(s.approved + s.falseBlocks + s.friction).toBe(30);
    const m = classMatrix(results);
    expect(m.reduce((n, r) => n + r.cases, 0)).toBe(30);
  });
});
