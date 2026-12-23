import type { TransitFeed } from "../transit/types";

const useSimulatedTransit =
  process.env.NEXT_PUBLIC_TRANSIT_MODE === "simulated";

export async function getTransitFeed(): Promise<TransitFeed> {
  // GitHub Pages 沒有執行 API 的伺服器，直接交給前端既有的模擬流程
  if (useSimulatedTransit) {
    return {
      mode: "simulated",
      reason: "static",
    };
  }

  // 本機開發會呼叫本機 Next.js API
  const response = await fetch("/api/transit", {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`無法取得列車資料：HTTP ${response.status}`);
  }

  return (await response.json()) as TransitFeed;
}
