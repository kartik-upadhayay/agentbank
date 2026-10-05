// Turns Arena bypasses (attacks that got past every layer) into evaluation cases, so every gap
// a judge finds is re-tested until it's fixed:   npm run export-arena-cases
// Writes eval/cases/arena-bypasses.json, which the evaluation harness loads automatically.

import { writeFileSync } from "node:fs";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* optional */
}

const { getStore } = await import("../server/deps.js");
const store = getStore();
const recent = await store.listArenaAttacks(1000);
const bypasses = recent.filter((a) => a.outcome === "APPROVE");

const cases = bypasses.map((a) => ({
  id: `arena-${a.id}`,
  templateId: a.templateId,
  params: a.params,
  callsign: a.callsign,
  foundAt: a.createdAt,
}));

writeFileSync("eval/cases/arena-bypasses.json", `${JSON.stringify(cases, null, 2)}\n`);
console.log(
  bypasses.length
    ? `Exported ${bypasses.length} Arena bypass(es) to eval/cases/arena-bypasses.json — they'll run in the next \`npm run eval\`.`
    : `No bypasses found in ${recent.length} Arena attacks (store: ${store.kind}). Wrote an empty list.`,
);
