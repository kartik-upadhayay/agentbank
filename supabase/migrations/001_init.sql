-- AgentBank database (Supabase / Postgres). Run once in the Supabase SQL Editor.
-- Writes happen only through the AgentBank API (server, secret key).
-- Browsers/phones get READ-ONLY access to public tables, and live updates via Realtime.

-- Demo session state (one row per console session)
create table if not exists worlds (
  id          text primary key,           -- session id (ses_…)
  state       jsonb not null,
  version     integer not null default 1,
  updated_at  timestamptz not null default now()
);

-- Bank-wide hash chain of signed receipts. UNIQUE(seq) stops two writers forking the chain.
create table if not exists receipts (
  seq         bigint primary key,
  id          text not null unique,
  session_id  text not null,
  hash        text not null,
  prev_hash   text not null,
  body        jsonb not null,             -- the full signed receipt
  signature   text not null,
  key_id      text not null,
  created_at  timestamptz not null default now()
);
create index if not exists receipts_session_idx on receipts (session_id);

-- Live feed for the projector and phones
create table if not exists events (
  id          bigserial primary key,
  ts          timestamptz not null default now(),
  kind        text not null,
  session_id  text,
  payload     jsonb not null
);

-- Every attack launched from a phone in the Arena
create table if not exists arena_attacks (
  id           text primary key,
  device_hash  text not null,
  callsign     text not null,
  template_id  text not null,
  params       jsonb not null,
  outcome      text not null,             -- BLOCK | STEP_UP | APPROVE
  caught_by    text,                      -- L1..L4, null if it got through
  code         text,
  title        text not null,
  amount_paise bigint not null,
  receipt_id   text,
  receipt_seq  bigint,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists arena_attacks_created_idx on arena_attacks (created_at desc);
create index if not exists arena_attacks_device_idx on arena_attacks (device_hash);

-- Cached intent-judge answers, shared by every server instance
create table if not exists verdict_cache (
  key         text primary key,
  verdict     jsonb not null,
  provider    text not null,
  model       text not null,
  created_at  timestamptz not null default now()
);

-- Rate-limit counters (per device, global hourly cap)
create table if not exists counters (
  key          text primary key,
  n            integer not null default 0,
  window_start timestamptz not null default now()
);

-- Atomic "add one to a counter inside a time window" used for rate limits.
create or replace function bump_counter(p_key text, p_window_seconds integer)
returns integer language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  insert into counters (key, n, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    n = case when counters.window_start < now() - make_interval(secs => p_window_seconds) then 1 else counters.n + 1 end,
    window_start = case when counters.window_start < now() - make_interval(secs => p_window_seconds) then now() else counters.window_start end
  returning n into v;
  return v;
end $$;

-- Scoreboard shown on the projector and phones
create or replace view scoreboard with (security_invoker = true) as
select
  count(*)::int                                         as attacks,
  count(*) filter (where outcome = 'BLOCK')::int        as blocked,
  count(*) filter (where outcome = 'STEP_UP')::int      as held,
  count(*) filter (where outcome = 'APPROVE')::int      as got_through,
  count(distinct device_hash)::int                      as players
from arena_attacks;

-- ── Row-level security: anyone may READ public tables; nobody may write from a browser ──
alter table worlds        enable row level security;
alter table receipts      enable row level security;
alter table events        enable row level security;
alter table arena_attacks enable row level security;
alter table verdict_cache enable row level security;
alter table counters      enable row level security;

drop policy if exists "public read" on receipts;
drop policy if exists "public read" on events;
drop policy if exists "public read" on arena_attacks;
create policy "public read" on receipts      for select to anon, authenticated using (true);
create policy "public read" on events        for select to anon, authenticated using (true);
create policy "public read" on arena_attacks for select to anon, authenticated using (true);
-- worlds, verdict_cache, counters: no policies → only the server's secret key can touch them.

-- Belt and braces: browsers may only READ the public tables; private tables are server-only.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke all on worlds, verdict_cache, counters from anon, authenticated;
grant select on receipts, events, arena_attacks, scoreboard to anon, authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke execute on function bump_counter(text, integer) from public, anon, authenticated;
grant execute on function bump_counter(text, integer) to service_role;

-- ── Realtime: push new feed events and arena attacks to phones and the projector ──
do $$ begin
  alter publication supabase_realtime add table events;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table arena_attacks;
exception when duplicate_object then null; end $$;
