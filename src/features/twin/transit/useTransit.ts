"use client";

import { useCallback, useEffect, useState } from "react";
import type { Line } from "./lines";
import { liveTrains } from "./live";
import { simulateLine } from "./simulate";
import type { TrainState, TransitFeed } from "./types";

const POLL_MS = 30_000;

/**
 * Asks /api/transit whether live data is available; if so, polls it every
 * 30 s (paused while the tab is hidden). `trainsAt` gives every train at a
 * moment — live where the feed covers a line, simulated otherwise — cheaply
 * enough to call every frame.
 */
export function useTransit(lines: readonly Line[] | null) {
  const [feed, setFeed] = useState<TransitFeed | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    let stopped = false;

    async function poll() {
      try {
        const res = await fetch("/api/transit", { signal: controller.signal, cache: "no-store" });
        // The boundary: only a successful response is trusted as a TransitFeed.
        if (!res.ok) throw new Error(`/api/transit: HTTP ${res.status}`);
        const next = (await res.json()) as TransitFeed;
        setFeed(next);
        // No key: nothing will change, so stop asking.
        if (next.mode === "simulated" && next.reason === "no-key") return;
      } catch (error) {
        if (controller.signal.aborted) return;
        setFeed({ mode: "simulated", reason: "error", message: String(error) });
      }
      if (!stopped && !document.hidden) timer = setTimeout(poll, POLL_MS);
    }
    const onVisibility = () => {
      clearTimeout(timer);
      if (!document.hidden) void poll();
    };
    void poll();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const trainsAt = useCallback(
    (now: number): TrainState[] => {
      if (!lines) return [];
      return lines.flatMap((line) => {
        const live = feed?.mode === "live" ? liveTrains(line, feed, now, lines) : null;
        return live ?? simulateLine(line, now);
      });
    },
    [lines, feed],
  );

  return { feed, trainsAt };
}
