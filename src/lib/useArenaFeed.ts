// Live Arena state for phones and the projector: scoreboard, recent attacks, leaderboard and
// the latest feed event. Uses Supabase Realtime when configured (updates in ~1 s); otherwise
// polls the API every 1.5 s. Either way, a slow safety poll runs in the background.

import { useCallback, useEffect, useRef, useState } from "react";
import type { ArenaAttackRecord, FeedEvent, LeaderRow, Scoreboard } from "../core/store/store";
import { arenaApi } from "./api";
import { getSupabase } from "./supabase";

export interface ArenaState {
  scoreboard: Scoreboard;
  recent: ArenaAttackRecord[];
  leaders: LeaderRow[];
  latest: FeedEvent | null;
  live: "realtime" | "polling" | "connecting";
}

const EMPTY: Scoreboard = { attacks: 0, blocked: 0, held: 0, gotThrough: 0, players: 0 };

export function useArenaFeed(enabled = true): ArenaState & { refresh: () => void } {
  const [scoreboard, setScoreboard] = useState<Scoreboard>(EMPTY);
  const [recent, setRecent] = useState<ArenaAttackRecord[]>([]);
  const [leaders, setLeaders] = useState<LeaderRow[]>([]);
  const [latest, setLatest] = useState<FeedEvent | null>(null);
  const [live, setLive] = useState<ArenaState["live"]>("connecting");
  const lastId = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const s = await arenaApi.state();
      setScoreboard(s.scoreboard);
      setRecent(s.recent);
      setLeaders(s.leaders);
    } catch {
      /* keep showing the last good state */
    }
  }, []);

  const pullEvents = useCallback(async () => {
    try {
      const f = await arenaApi.feed(lastId.current);
      if (f.events.length) {
        lastId.current = f.events[f.events.length - 1]!.id;
        setLatest(f.events[f.events.length - 1]!);
        void refresh();
      }
      setScoreboard(f.scoreboard);
    } catch {
      /* try again next tick */
    }
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let poll: ReturnType<typeof setInterval> | null = null;
    let cleanup: (() => void) | null = null;

    // Start from "now": the ticker shows new arrivals, the lists show history.
    void arenaApi.state().then((s) => {
      if (cancelled) return;
      lastId.current = s.lastEventId;
      setScoreboard(s.scoreboard);
      setRecent(s.recent);
      setLeaders(s.leaders);
    }).catch(() => {});

    const startPolling = () => {
      if (cancelled || poll) return;
      setLive("polling");
      poll = setInterval(() => void pullEvents(), 1500);
    };

    void getSupabase().then((sb) => {
      if (cancelled) return;
      if (!sb) return startPolling();
      const channel = sb
        .channel("arena-feed")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "events" }, (msg) => {
          const row = msg.new as { id: number; ts: string; kind: "arena"; session_id: string | null; payload: Record<string, unknown> };
          lastId.current = Math.max(lastId.current, Number(row.id));
          setLatest({ id: Number(row.id), ts: row.ts, kind: row.kind, sessionId: row.session_id, payload: row.payload });
          void refresh();
        })
        .subscribe((status) => {
          if (cancelled) return;
          if (status === "SUBSCRIBED") setLive("realtime");
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") startPolling();
        });
      cleanup = () => void sb.removeChannel(channel);
      // If Realtime hasn't connected within 6 s, poll instead.
      setTimeout(() => {
        if (!cancelled && channel.state !== "joined") startPolling();
      }, 6000);
    });

    // Safety net: even with Realtime, re-read the full state every 10 s.
    const safety = setInterval(() => void refresh(), 10_000);

    return () => {
      cancelled = true;
      if (poll) clearInterval(poll);
      clearInterval(safety);
      cleanup?.();
    };
  }, [enabled, pullEvents, refresh]);

  return { scoreboard, recent, leaders, latest, live, refresh: () => void refresh() };
}
