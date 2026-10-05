// Clears the Arena before a demo so the scoreboard starts at zero.
//   npm run reset-demo            arena attacks, feed events, rate-limit counters
//   npm run reset-demo -- --all   also every receipt (the chain restarts at #1) and saved sessions
// Cached AI verdicts are always kept, so the demo stays fast.

import { createClient } from "@supabase/supabase-js";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* optional */
}
const url = process.env.SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !key) {
  console.log("Supabase isn't configured in .env.local — nothing to reset (the in-memory store resets when the server restarts).");
  process.exit(0);
}
const all = process.argv.includes("--all");
const db = createClient(url, key, { auth: { persistSession: false } });

const wipe = async (table: string, column: string, op: "neq" | "gte", value: string | number) => {
  const q = db.from(table).delete({ count: "exact" });
  const { error, count } = op === "neq" ? await q.neq(column, value as string) : await q.gte(column, value as number);
  console.log(error ? `✗ ${table}: ${error.message}` : `✓ ${table}: removed ${count ?? 0} rows`);
};

await wipe("arena_attacks", "id", "neq", "");
await wipe("events", "id", "gte", 0);
await wipe("counters", "key", "neq", "");
if (all) {
  await wipe("receipts", "seq", "gte", 0);
  await wipe("worlds", "id", "neq", "");
}
console.log(all ? "\nArena, receipts and sessions cleared. AI cache kept." : "\nArena cleared. Receipts and AI cache kept.");
