/**
 * Simplified city model built by scripts/twin/build-taipei-main.mjs from
 * OpenStreetMap. Units are metres around the origin: x east, z south, y up.
 */
export type LineKind = "metro" | "tra" | "hsr";

export type CityBuilding = {
  /** Height in metres. */
  h: number;
  /** 1 when the height was estimated from the building type (no height data in OSM). */
  est?: 1;
  /** Footprint, flat [x0, z0, x1, z1, …], counter-clockwise seen from above. */
  p: number[];
};

export type CityLine = {
  id: string; // BL, R, G, O, A, TRA, HSR
  kind: LineKind;
  name: string;
  color: string;
  /** Track centreline, flat [x0, z0, x1, z1, …]. */
  pts: number[];
  /** Stations in order along the line; `s` = distance from the line's start (m). */
  stations: { name: string; ref: string; s: number }[];
};

export type CityStation = { name: string; kinds: LineKind[]; x: number; z: number };

export type CityData = {
  name: string;
  origin: { lat: number; lon: number };
  buildingRadius: number;
  railRadius: number;
  attribution: string;
  osmTimestamp?: string;
  buildings: CityBuilding[];
  lines: CityLine[];
  stations: CityStation[];
};

/** Fetched on demand (not bundled): the page shell renders first. */
export async function loadCity(signal?: AbortSignal): Promise<CityData> {
  const res = await fetch("/data/twin/taipei-main.json", { signal });
  if (!res.ok) throw new Error(`city data: HTTP ${res.status}`);
  return res.json();
}
