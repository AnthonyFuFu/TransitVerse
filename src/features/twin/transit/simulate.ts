import type { Line } from "./lines";
import type { TrainState } from "./types";

/*
 * Timetable-free simulation: trains enter each end of the line every `headway`
 * seconds, run at `speed` and stop `dwell` seconds at every station. It is a
 * pure function of the clock, so everyone sees the same trains at the same time.
 */

type Stop = { name: string; at: number };
/** Run profile for one direction: where the train is `e` seconds after entering. */
type Profile = { total: number; stops: Stop[]; position: (e: number) => { d: number; atStation: string | null } };

function profile(length: number, stops: Stop[], speed: number, dwell: number): Profile {
  // Timeline of alternating run / dwell legs.
  const legs: { t0: number; t1: number; d0: number; d1: number; station: string | null }[] = [];
  let t = 0;
  let d = 0;
  for (const st of stops) {
    const run = (st.at - d) / speed;
    legs.push({ t0: t, t1: t + run, d0: d, d1: st.at, station: null });
    t += run;
    legs.push({ t0: t, t1: t + dwell, d0: st.at, d1: st.at, station: st.name });
    t += dwell;
    d = st.at;
  }
  legs.push({ t0: t, t1: t + (length - d) / speed, d0: d, d1: length, station: null });
  const total = legs.at(-1)!.t1;
  return {
    total,
    stops,
    position(e) {
      const leg = legs.find((l) => e <= l.t1) ?? legs.at(-1)!;
      const k = leg.t1 > leg.t0 ? (e - leg.t0) / (leg.t1 - leg.t0) : 1;
      return { d: leg.d0 + (leg.d1 - leg.d0) * Math.min(1, Math.max(0, k)), atStation: leg.station };
    },
  };
}

const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

type Sim = { line: Line; dir: 1 | -1; profile: Profile; offset: number };
const cache = new WeakMap<Line, Sim[]>();

function simsFor(line: Line): Sim[] {
  let sims = cache.get(line);
  if (!sims) {
    const L = line.path.length;
    const { speed, dwell, headway } = line.config;
    const forward = line.stations.map((st) => ({ name: st.name, at: st.s }));
    const backward = [...forward].reverse().map((st) => ({ name: st.name, at: L - st.at }));
    sims = [
      { line, dir: 1, profile: profile(L, forward, speed, dwell), offset: hash(`${line.id}+`) % headway },
      { line, dir: -1, profile: profile(L, backward, speed, dwell), offset: hash(`${line.id}-`) % headway },
    ];
    cache.set(line, sims);
  }
  return sims;
}

/** All simulated trains on a line at time `now` (seconds since the epoch). */
export function simulateLine(line: Line, now: number): TrainState[] {
  const out: TrainState[] = [];
  for (const { dir, profile: p, offset } of simsFor(line)) {
    const H = line.config.headway;
    const phase = (((now - offset) % H) + H) % H;
    for (let e = phase; e <= p.total; e += H) {
      const run = Math.floor((now - offset - e) / H); // which departure: a stable train id
      const { d, atStation } = p.position(e);
      const next = p.stops.find((st) => st.at > d + 0.5)?.name ?? null;
      out.push({
        id: `${line.id}${dir > 0 ? "+" : "-"}${run}`,
        lineId: line.id,
        dir,
        s: dir > 0 ? d : line.path.length - d,
        atStation,
        nextStation: next,
        towards: dir > 0 ? line.towards.forward : line.towards.backward,
        trainNo: null,
        delayMin: null,
        source: "simulated",
      });
    }
  }
  return out;
}

/** Simulated waits (seconds) for the next trains at a station, per direction. */
export function nextArrivals(line: Line, station: string, now: number, count = 2) {
  return simsFor(line).map(({ dir, profile: p, offset }) => {
    const H = line.config.headway;
    const stopIndex = p.stops.findIndex((st) => st.name === station);
    if (stopIndex < 0) return { towards: dir > 0 ? line.towards.forward : line.towards.backward, waits: [] as number[] };
    // Elapsed time (since entering) at which a train reaches this stop.
    let arrive = 0;
    let d = 0;
    for (let i = 0; i <= stopIndex; i++) {
      arrive += (p.stops[i].at - d) / line.config.speed + (i < stopIndex ? line.config.dwell : 0);
      d = p.stops[i].at;
    }
    const phase = (((now - offset) % H) + H) % H;
    const first = (((arrive - phase) % H) + H) % H;
    return {
      towards: dir > 0 ? line.towards.forward : line.towards.backward,
      waits: Array.from({ length: count }, (_, k) => first + k * H),
    };
  });
}
