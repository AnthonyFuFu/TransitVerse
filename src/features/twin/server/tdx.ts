/**
 * Server-only: TDX (運輸資料流通服務, tdx.transportdata.tw) access.
 * Credentials come from TDX_CLIENT_ID / TDX_CLIENT_SECRET in .env.local and
 * never reach the browser — the client only sees /api/transit's output.
 *
 * Endpoints used (TDX "basic" plan):
 * - 臺鐵列車即時位置 v3 Rail/TRA/TrainLiveBoard: which station each train is
 *   at / approaching / has left, and its delay. Updated about every 30 s.
 * - 臺北捷運 即時到離站 v2 Rail/Metro/LiveBoard/TRTC: per station, minutes
 *   until the next train towards each destination.
 * NOTE: written from the TDX documentation; field handling is defensive
 * because it has not yet been run against a real key in this project.
 */

const TOKEN_URL = "https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token";
const API = "https://tdx.transportdata.tw/api/basic";

export type TraLive = { trainNo: string; type: string; station: string; status: 0 | 1 | 2; delayMin: number };
export type MetroLive = { line: string; station: string; stationName: string; destination: string; etaSec: number };
export type TransitFeed =
  | { mode: "simulated"; reason: "no-key" | "error"; message?: string }
  | { mode: "live"; updatedAt: string; tra: TraLive[]; metro: MetroLive[] };

export const hasTdxKey = () => !!(process.env.TDX_CLIENT_ID && process.env.TDX_CLIENT_SECRET);

let token: { value: string; expires: number } | null = null;

async function accessToken(): Promise<string> {
  if (token && Date.now() < token.expires) return token.value;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.TDX_CLIENT_ID!,
      client_secret: process.env.TDX_CLIENT_SECRET!,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`TDX token: HTTP ${res.status}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  // Renew a minute early.
  token = { value: json.access_token, expires: Date.now() + (json.expires_in - 60) * 1000 };
  return token.value;
}

async function tdx<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}${path.includes("?") ? "&" : "?"}$format=JSON`, {
    headers: { authorization: `Bearer ${await accessToken()}`, "accept-encoding": "gzip" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`TDX ${path}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

type Name = { Zh_tw?: string };
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

async function fetchTra(): Promise<TraLive[]> {
  const json = await tdx<{ TrainLiveBoards?: unknown[] } | unknown[]>("/v3/Rail/TRA/TrainLiveBoard");
  const rows = (Array.isArray(json) ? json : (json.TrainLiveBoards ?? [])) as Record<string, unknown>[];
  return rows.map((r) => ({
    trainNo: str(r.TrainNo),
    type: str((r.TrainTypeName as Name | undefined)?.Zh_tw),
    station: str((r.StationName as Name | undefined)?.Zh_tw) || str(r.StationID),
    status: (Number(r.TrainStationStatus) || 0) as 0 | 1 | 2,
    delayMin: Number(r.DelayTime) || 0,
  }));
}

async function fetchMetro(): Promise<MetroLive[]> {
  const rows = (await tdx<Record<string, unknown>[]>("/v2/Rail/Metro/LiveBoard/TRTC")) ?? [];
  return rows
    .map((r) => ({
      line: str(r.LineID),
      station: str(r.StationID),
      stationName: str((r.StationName as Name | undefined)?.Zh_tw),
      destination: str(r.DestinationStationID),
      // EstimateTime is in minutes on the TRTC LiveBoard.
      etaSec: Number(r.EstimateTime) * 60,
    }))
    .filter((r) => r.line && r.station && Number.isFinite(r.etaSec));
}

// One upstream call per 25 s however many visitors poll: within TDX rate limits.
let cached: { at: number; feed: TransitFeed } | null = null;
const TTL = 25_000;

export async function transitFeed(): Promise<TransitFeed> {
  if (!hasTdxKey()) return { mode: "simulated", reason: "no-key" };
  if (cached && Date.now() - cached.at < TTL) return cached.feed;
  try {
    const [tra, metro] = await Promise.all([fetchTra(), fetchMetro()]);
    const feed: TransitFeed = { mode: "live", updatedAt: new Date().toISOString(), tra, metro };
    cached = { at: Date.now(), feed };
    return feed;
  } catch (error) {
    console.error("[transit]", error);
    const feed: TransitFeed = { mode: "simulated", reason: "error", message: "即時資料暫時無法取得" };
    cached = { at: Date.now(), feed };
    return feed;
  }
}
