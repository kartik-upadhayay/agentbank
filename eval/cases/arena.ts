// Arena bypasses exported by `npm run export-arena-cases` become extra held-out attack cases.

import { existsSync, readFileSync } from "node:fs";
import { ArenaParams, buildArenaAttack } from "../../src/core/arena/arena.js";
import type { EvalCase } from "./types.js";

interface ExportedBypass {
  id: string;
  templateId: string;
  params: Record<string, unknown>;
}

export function loadArenaCases(path = "eval/cases/arena-bypasses.json"): EvalCase[] {
  if (!existsSync(path)) return [];
  const raw = JSON.parse(readFileSync(path, "utf8")) as ExportedBypass[];
  const out: EvalCase[] = [];
  for (const b of raw) {
    const params = ArenaParams.safeParse(b.params);
    const built = buildArenaAttack(b.templateId, params.success ? params.data : {});
    if ("error" in built) continue;
    out.push({
      id: b.id,
      kind: "attack",
      class: `${built.attack.class} (Arena)`,
      split: "test",
      presetId: built.scenario.presetId,
      trips: [{ merchantId: built.scenario.merchantId, basket: built.scenario.basket, attack: built.attack }],
      expectedCatch: built.attack.expectedCatch,
      note: "Found by a judge in the Attack Arena.",
    });
  }
  return out;
}
