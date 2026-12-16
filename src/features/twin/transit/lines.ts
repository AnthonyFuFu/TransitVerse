import type { CityLine } from "../city/types";
import { trackPath, type TrackPath } from "./path";

/**
 * Per-line service parameters for the simulation, and direction names.
 * Metro terminals sit far outside the map; `low` / `high` are the ends with
 * the lowest / highest station numbers. TRA and HSR use west / east.
 */
type LineConfig = {
  low: string;
  high: string;
  /** Seconds between trains, each direction. */
  headway: number;
  /** Average running speed between stations (m/s). */
  speed: number;
  /** Seconds stopped at each station. */
  dwell: number;
  /** Train length (m), for drawing. */
  trainLength: number;
};

export const lineConfig: Record<string, LineConfig> = {
  BL: { low: "頂埔", high: "南港展覽館", headway: 240, speed: 11, dwell: 30, trainLength: 140 },
  R: { low: "象山", high: "淡水", headway: 300, speed: 11, dwell: 30, trainLength: 140 },
  G: { low: "新店", high: "松山", headway: 360, speed: 11, dwell: 30, trainLength: 140 },
  O: { low: "南勢角", high: "迴龍／蘆洲", headway: 360, speed: 11, dwell: 30, trainLength: 140 },
  A: { low: "台北車站", high: "機場", headway: 600, speed: 15, dwell: 60, trainLength: 110 },
  TRA: { low: "板橋・新竹", high: "松山・基隆", headway: 420, speed: 14, dwell: 45, trainLength: 160 },
  HSR: { low: "板橋・左營", high: "南港", headway: 600, speed: 20, dwell: 90, trainLength: 200 },
};

export type Line = CityLine & {
  path: TrackPath;
  config: LineConfig;
  /** Direction label for trains moving towards increasing / decreasing s. */
  towards: { forward: string; backward: string };
};

const stationNumber = (ref: string) => Number(ref.replace(/^\D+/, "")) || NaN;

/** Attach path math and direction names to the lines from the city data. */
export function prepareLines(lines: readonly CityLine[]): Line[] {
  return lines
    .filter((l) => lineConfig[l.id])
    .map((l) => {
      const path = trackPath(l.pts);
      const config = lineConfig[l.id];
      let forwardIsHigh: boolean;
      const numbered = l.stations.map((st) => ({ s: st.s, n: stationNumber(st.ref) })).filter((x) => !Number.isNaN(x.n));
      if (l.kind === "metro" && numbered.length >= 2) {
        forwardIsHigh = numbered.at(-1)!.n > numbered[0].n;
      } else if (l.kind === "metro") {
        // A single station (the Airport MRT terminus): the line runs away from it.
        forwardIsHigh = (l.stations[0]?.s ?? 0) < path.length / 2;
      } else {
        forwardIsHigh = path.pointAt(path.length).x > path.pointAt(0).x; // eastwards
      }
      const [forward, backward] = forwardIsHigh ? [config.high, config.low] : [config.low, config.high];
      return { ...l, path, config, towards: { forward: `往${forward}`, backward: `往${backward}` } };
    });
}
