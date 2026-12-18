import { riderName, type Line } from "./lines";
import { nextArrivals } from "./simulate";

/** One row on a station's board: the next train on one line, one direction. */
export type ArrivalRow = { key: string; name: string; color: string; towards: string; wait: number };

/**
 * The line's own name for a labelled station. City labels and line stations
 * come from different OSM objects, which spell 台北 / 臺北 / 台北車站 differently;
 * Airport MRT stations are labelled separately with a「（機捷）」suffix.
 */
export function stopFor(line: Line, label: string): string | null {
  const airport = label.endsWith("（機捷）");
  if (airport !== (line.group === "A")) return null;
  const want = label.replace("（機捷）", "");
  const canon = (n: string) => {
    const t = n.replace(/臺/g, "台");
    return t === "台北" ? "台北車站" : t;
  };
  return line.stations.find((s) => canon(s.name) === want)?.name ?? null;
}

/**
 * Next train per line and direction at a station, soonest first within each
 * line. On shared trunks (e.g. 中和新蘆線) the soonest branch train wins, and
 * trains terminating at this station are left out.
 */
export function stationArrivals(lines: readonly Line[], label: string, now: number): ArrivalRow[] {
  const rows = new Map<string, ArrivalRow>();
  for (const line of lines) {
    const stop = stopFor(line, label);
    if (!stop) continue;
    for (const a of nextArrivals(line, stop, now, 1)) {
      if (!a.waits.length || a.towards === `往${stop}`) continue;
      const key = `${line.group}${a.towards}`;
      const prev = rows.get(key);
      if (!prev || a.waits[0] < prev.wait) {
        rows.set(key, { key, name: riderName(line), color: line.color, towards: a.towards, wait: a.waits[0] });
      }
    }
  }
  return [...rows.values()];
}
