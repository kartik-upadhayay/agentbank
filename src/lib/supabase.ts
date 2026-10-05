// Browser-side Supabase client, used ONLY to receive live updates (Realtime) — read-only.
// All writes go through the AgentBank API. Returns null when Supabase isn't configured, and the
// app falls back to polling. Loaded lazily so pages that don't need it stay small.

import type { SupabaseClient } from "@supabase/supabase-js";

const URL = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

let client: Promise<SupabaseClient | null> | null = null;

export function getSupabase(): Promise<SupabaseClient | null> {
  if (!URL || !KEY) return Promise.resolve(null);
  if (!client) {
    client = import("@supabase/supabase-js")
      .then(({ createClient }) => createClient(URL, KEY, { auth: { persistSession: false } }))
      .catch(() => null);
  }
  return client;
}
