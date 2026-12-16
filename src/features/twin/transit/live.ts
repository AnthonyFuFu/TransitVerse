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
/** Whether station numbers grow with s along this service. */
function forwardIsHigh(line: Line) {
  const numbered = line.stations.map((st) => num(st.ref)).filter((n) => !Number.isNaN(n));
  return numbered.length < 2 || numbered.at(-1)! > numbered[0];
}
/** Lines Taipei Metro (TRTC) reports in the TDX LiveBoard. */
const TRTC = new Set(["BL", "BR", "R", "G", "O"]);

function traTrains(line: Line, rows: TraLive[], elapsed: number): TrainState[] {
  const out: TrainState[] = [];
  for (const r of rows) {
    const st = line.stations.find((s) => norm(s.name) === norm(r.station));
    if (!st) continue;
    // TRA train numbers: odd = southbound, which here runs west (towards 板橋・新竹).
    const south = Number(r.trainNo) % 2 === 1;
    const forwardIsWest = line.path.pointAt(line.path.length).x < line.path.pointAt(0).x;
    const dir: 1 | -1 = south === forwardIsWest ? 1 : -1;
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

/**
 * Which service a report belongs to when branches share a trunk (中和新蘆線):
 * the one serving both the station and the destination; for a destination
 * beyond the model's edge, the one whose station numbers come closest to it.
 * Trunk-only trips (e.g. towards 南勢角) go to the first service, so a train
 * is never drawn twice.
 */
function ownerOf(r: MetroLive, siblings: readonly Line[]): Line | undefined {
  const serving = siblings.filter((l) => l.stations.some((s) => s.ref === r.station || norm(s.name) === norm(r.stationName)));
  const withDest = serving.filter((l) => l.stations.some((s) => s.ref === r.destination));
  if (withDest.length) return withDest[0];
  const target = num(r.destination);
  const gap = (l: Line) => Math.min(...l.stations.map((s) => Math.abs(num(s.ref) - target)).filter((d) => !Number.isNaN(d)));
  return [...serving].sort((a, b) => gap(a) - gap(b))[0];
}

function metroTrains(line: Line, rows: MetroLive[], elapsed: number, siblings: readonly Line[]): TrainState[] {
  const candidates: (TrainState & { eta: number })[] = [];
  for (const r of rows) {
    if (r.line !== line.group) continue;
    const st = line.stations.find((s) => s.ref === r.station) ?? line.stations.find((s) => norm(s.name) === norm(r.stationName));
    if (!st) continue;
    if (ownerOf(r, siblings) !== line) continue;
    const dest = line.stations.find((s) => s.ref === r.destination);
    let dir: 1 | -1;
    if (dest && dest.s !== st.s) dir = dest.s > st.s ? 1 : -1;
    else dir = num(r.destination) > num(r.station) === forwardIsHigh(line) ? 1 : -1;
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
export function liveTrains(
  line: Line,
  feed: Extract<TransitFeed, { mode: "live" }>,
  now: number,
  all: readonly Line[] = [line],
): TrainState[] | null {
  const elapsed = Math.max(0, now - Date.parse(feed.updatedAt) / 1000);
  if (line.kind === "tra") return traTrains(line, feed.tra, elapsed);
  if (line.kind === "metro" && TRTC.has(line.group)) {
    return metroTrains(line, feed.metro, elapsed, all.filter((o) => o.group === line.group));
  }
  return null; // HSR, Airport MRT and New Taipei Metro have no live position feed here
}
