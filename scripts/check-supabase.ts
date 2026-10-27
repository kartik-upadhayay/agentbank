// Security + Realtime check for the Supabase project, using the PUBLIC (browser) key only.
// Expected: public tables readable, private tables invisible, every write refused,
// and a new arena event arrives over Realtime.   npm run check-supabase

import { createClient } from "@supabase/supabase-js";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* optional */
}
const url = process.env.VITE_SUPABASE_URL?.trim();
const anon = process.env.VITE_SUPABASE_ANON_KEY?.trim();
if (!url || !anon) {
  console.log("VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing in .env.local");
  process.exit(1);
}
const sb = createClient(url, anon, { auth: { persistSession: false } });
let failures = 0;
const expect = (ok: boolean, label: string) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
};

// If the project can't be reached at all, every "public cannot …" check below would pass for the
// wrong reason (the request failed, not the security rule) — so stop here and say why.
{
  const { error } = await sb.from("receipts").select("seq", { count: "exact", head: true });
  if (error && /fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(error.message)) {
    console.log(`FAIL  Supabase is unreachable (${error.message}).`);
    console.log("\nFree projects pause after about a week without use: open the Supabase dashboard and click Restore, then run this again.");
    process.exit(1);
  }
}

for (const t of ["receipts", "events", "arena_attacks", "scoreboard"]) {
  const { error } = await sb.from(t).select("*").limit(1);
  expect(!error, `public can read ${t}${error ? ` (${error.message})` : ""}`);
}
for (const t of ["worlds", "verdict_cache", "counters"]) {
  const { data, error } = await sb.from(t).select("*").limit(1);
  expect(!!error || (data ?? []).length === 0, `public cannot see ${t}`);
}
{
  const { error } = await sb.from("events").insert({ kind: "arena", payload: { fake: true } });
  expect(!!error, "public cannot write events");
  const { error: e2 } = await sb.from("arena_attacks").update({ hidden: true }).neq("id", "");
  const { data: after } = await sb.from("arena_attacks").select("id").eq("hidden", true).limit(1);
  expect(!!e2 || (after ?? []).length === 0, "public cannot change arena attacks");
  const { error: e3 } = await sb.from("receipts").delete().neq("id", "");
  const { count } = await sb.from("receipts").select("seq", { count: "exact", head: true });
  expect(!!e3 || (count ?? 0) > 0, "public cannot delete receipts");
  const { error: e4 } = await sb.rpc("bump_counter", { p_key: "x", p_window_seconds: 1 });
  expect(!!e4, "public cannot call bump_counter");
}

// Realtime: subscribe, then trigger an attack through the local API, and wait for the event.
const got = await new Promise<boolean>((resolve) => {
  const timer = setTimeout(() => resolve(false), 15000);
  const ch = sb
    .channel("check")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "events" }, () => {
      clearTimeout(timer);
      void sb.removeChannel(ch);
      resolve(true);
    })
    .subscribe(async (status) => {
      if (status !== "SUBSCRIBED") return;
      await fetch("http://localhost:8787/api/arena/attack", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deviceId: `check-${Date.now()}`, templateId: "price-switch", params: {} }),
      }).catch(() => {});
    });
});
expect(got, "Realtime delivers a new arena event to a browser key");

console.log(failures ? `\n${failures} check(s) failed` : "\nAll Supabase checks passed");
process.exit(failures ? 1 : 0);
