import type { CityLine } from "../city/types";
import { trackPath, type TrackPath } from "./path";

/** Service parameters for the simulation (rough peak-hour values). */
type LineConfig = {
  /** Seconds between trains, each direction. */
  headway: number;
  /** Average running speed between stations (m/s). */
  speed: number;
  /** Seconds stopped at each station. */
  dwell: number;
  /** Train length (m), for drawing. */
  trainLength: number;
};

const metro = { speed: 11, dwell: 30, trainLength: 140 };
const lightRail = { headway: 900, speed: 7, dwell: 25, trainLength: 35 };

/** By service id. Branches run every other train, so trunks see the combined headway. */
export const lineConfig: Record<string, LineConfig> = {
  BL: { ...metro, headway: 240 },
  BR: { headway: 180, speed: 10, dwell: 25, trainLength: 75 },
  R: { ...metro, headway: 300 },
  "R-XB": { ...metro, headway: 600, speed: 9, trainLength: 70 },
  G: { ...metro, headway: 300 },
  "G-XBT": { ...metro, headway: 600, speed: 9, trainLength: 70 },
  "O-HL": { ...metro, headway: 600 },
  "O-LZ": { ...metro, headway: 600 },
  Y: { ...metro, headway: 360, trainLength: 90 },
  A: { headway: 600, speed: 15, dwell: 50, trainLength: 110 },
  V: lightRail,
  K: lightRail,
  TRA: { headway: 420, speed: 14, dwell: 45, trainLength: 160 },
  HSR: { headway: 600, speed: 20, dwell: 90, trainLength: 200 },
};

export type Line = CityLine & {
  path: TrackPath;
  config: LineConfig;
  /** Direction label for trains moving towards increasing / decreasing s. */
  towards: { forward: string; backward: string };
};

/** A legend entry: one line as riders know it, possibly several services. */
export type LineGroup = { id: string; name: string; color: string; services: string[] };

/** Attach path math and direction names to the lines from the city data. */
export function prepareLines(lines: readonly CityLine[]): Line[] {
  return lines
    .filter((l) => lineConfig[l.id] && l.pts.length >= 4)
    .map((l) => ({
      ...l,
      path: trackPath(l.pts),
      config: lineConfig[l.id],
      towards: { forward: `往${l.towards.forward}`, backward: `往${l.towards.backward}` },
    }));
}

/** The line as riders name it, without the branch, e.g. 中和新蘆線（蘆洲） → 中和新蘆線. */
export const riderName = (line: { name: string }) => line.name.replace(/（.*）$/, "");

export function lineGroups(lines: readonly Line[]): LineGroup[] {
  const groups = new Map<string, LineGroup>();
  for (const l of lines) {
    const g = groups.get(l.group);
    if (g) {
      g.services.push(l.id);
      if (l.id === l.group) Object.assign(g, { name: l.name, color: l.color });
    } else {
      groups.set(l.group, { id: l.group, name: riderName(l), color: l.color, services: [l.id] });
    }
  }
  return [...groups.values()];
}
