"use client";

import { useCallback, useEffect, useState } from "react";
import type { Line } from "./lines";
import { liveTrains } from "./live";
import { simulateLine } from "./simulate";
import type { TrainState, TransitFeed } from "./types";

const POLL_MS = 30_000;

// GitHub Pages 建置時設定為 "simulated"；本機未設定時使用即時 API。
const USE_SIMULATED_TRANSIT =
  process.env.NEXT_PUBLIC_TRANSIT_MODE === "simulated";

export function useTransit(lines: readonly Line[] | null) {
  const [feed, setFeed] = useState<TransitFeed | null>(() =>
    USE_SIMULATED_TRANSIT
      ? { mode: "simulated", reason: "static" }
      : null,
  );

  useEffect(() => {
    // 靜態部署沒有 API，模擬 feed 已經由 useState 初始值設定。
    if (USE_SIMULATED_TRANSIT) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let activeController: AbortController | undefined;

    async function poll() {
      const controller = new AbortController();
      activeController = controller;

      try {
        const response = await fetch("/api/transit", {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`/api/transit: HTTP ${response.status}`);
        }

        const next = (await response.json()) as TransitFeed;
        setFeed(next);

        // 沒有 TDX 金鑰時資料不會改變，不需要繼續輪詢。
        if (next.mode === "simulated" && next.reason === "no-key") return;
      } catch (error) {
        if (controller.signal.aborted) return;

        setFeed({
          mode: "simulated",
          reason: "error",
          message: String(error),
        });
      }

      if (!stopped && !document.hidden) {
        timer = setTimeout(() => {
          void poll();
        }, POLL_MS);
      }
    }

    function onVisibilityChange() {
      if (document.hidden) {
        clearTimeout(timer);
        activeController?.abort();
        return;
      }

      clearTimeout(timer);
      void poll();
    }

    void poll();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stopped = true;
      activeController?.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const trainsAt = useCallback(
    (now: number): TrainState[] => {
      if (!lines) return [];

      return lines.flatMap((line) => {
        const live =
          feed?.mode === "live"
            ? liveTrains(line, feed, now, lines)
            : null;

        return live ?? simulateLine(line, now);
      });
    },
    [lines, feed],
  );

  return { feed, trainsAt };
}
