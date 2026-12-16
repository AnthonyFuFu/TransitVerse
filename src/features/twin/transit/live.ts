import type { MetroLive, TraLive, TransitFeed } from "../server/tdx";
import type { Line } from "./lines";
import type { TrainState } from "./types";

/*
 * Turn TDX live data into positions on the map. Neither feed gives GPS
 * coordinates, so positions are inferred:
 * - TRA: the station a train is at / approaching / has left, plus its speed
 *   since the last update.
 * - Taipei Metro: minutes until the next train at each station → distance
 *   before that station. Several stations report the same train; trains on a
 *   line and direction closer than MERGE_M are merged.
 */
const MERGE_M = 220;
const APPROACH_M = 250;
const norm = (name: string) => name.replace(/臺/g, "台").replace(/站$/, "");
const num = (ref: string) => Number(ref.replace(/^\D+/, "")) || NaN;
const forwardIsHigh = (line: Line) => line.towards.forward === `往${line.config.high}`;

function traTrains(line: Line, rows: TraLive[], elapsed: number): TrainState[] {
  const out: TrainState[] = [];
  for (const r of rows) {
    const st = line.stations.find((s) => norm(s.name) === norm(r.station));
    if (!st) continue;
    // TRA train numbers: odd = southbound (towards 板橋・新竹, the line's "low" end).
    const south = Number(r.trainNo) % 2 === 1;
    const dir: 1 | -1 = south === forwardIsHigh(line) ? -1 : 1;
    let s = st.s;
    if (r.status === 0) s -= dir * APPROACH_M;
    if (r.status === 2) s += dir * (APPROACH_M + line.config.speed * Math.min(elapsed, 90));
    if (s < 0 || s > line.path.length) continue;
    const ahead = line.stations.filter((x) => (x.s - s) * dir > 1).sort((a, b) => (a.s - b.s) * dir)[0];
    out.push({
      id: `TRA-${r.trainNo}`,
      lineId: line.id,
      dir,
      s,
      atStation: r.status === 1 ? st.name : null,
      nextStation: r.status === 0 ? st.name : (ahead?.name ?? null),
      towards: dir > 0 ? line.towards.forward : line.towards.backward,
      trainNo: `${r.type || "列車"} ${r.trainNo}`.trim(),
      delayMin: r.delayMin,
      source: "live",
    });
  }
  return out;
}

/**
 * Where a train is that reaches station `at` in `eta` seconds, moving in `dir`:
 * walk back along the line, spending run time between stations and the dwell
 * time at each intermediate one.
 */
function positionBefore(line: Line, at: number, dir: 1 | -1, eta: number): number {
  const { speed, dwell } = line.config;
  const behind = line.stations
    .map((st) => st.s)
    .filter((s) => (at - s) * dir > 1)
    .sort((a, b) => (b - a) * dir); // nearest first
  let pos = at;
  let left = eta;
  for (const prev of behind) {
    const run = Math.abs(pos - prev) / speed;
    if (left <= run) return pos - dir * left * speed;
    left -= run;
    pos = prev;
    if (left <= dwell) return pos; // dwelling at the previous station
    left -= dwell;
  }
  return pos - dir * left * speed;
}

function metroTrains(line: Line, rows: MetroLive[], elapsed: number): TrainState[] {
  const candidates: (TrainState & { eta: number })[] = [];
  for (const r of rows) {
    if (r.line !== line.id) continue;
    const st = line.stations.find((s) => s.ref === r.station) ?? line.stations.find((s) => norm(s.name) === norm(r.stationName));
    if (!st) continue;
    const up = num(r.destination) > num(r.station);
    const dir: 1 | -1 = up === forwardIsHigh(line) ? 1 : -1;
    const eta = Math.max(0, r.etaSec - elapsed);
    const s = positionBefore(line, st.s, dir, eta);
    if (s < 0 || s > line.path.length) continue;
    candidates.push({
      id: `${line.id}-${dir}-${st.ref}`,
      lineId: line.id,
      dir,
      s,
      atStation: eta < 20 ? st.name : null,
      nextStation: st.name,
      towards: dir > 0 ? line.towards.forward : line.towards.backward,
      trainNo: null,
      delayMin: null,
      source: "live",
      eta,
    });
  }
  // Merge reports of the same train (keep the one from the station it reaches first).
  const out: TrainState[] = [];
  for (const c of candidates.sort((a, b) => a.eta - b.eta)) {
    if (out.some((t) => t.dir === c.dir && Math.abs(t.s - c.s) < MERGE_M)) continue;
    const { eta: _eta, ...train } = c;
    void _eta;
    out.push(train);
  }
  return out;
}

/** Live trains for the lines the feed covers; null for lines it doesn't (those stay simulated). */
export function liveTrains(line: Line, feed: Extract<TransitFeed, { mode: "live" }>, now: number): TrainState[] | null {
  const elapsed = Math.max(0, now - Date.parse(feed.updatedAt) / 1000);
  if (line.kind === "tra") return traTrains(line, feed.tra, elapsed);
  if (line.kind === "metro" && line.id !== "A") return metroTrains(line, feed.metro, elapsed);
  return null; // HSR and the Airport MRT have no live position feed
}
