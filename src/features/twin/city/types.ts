/**
 * Taipei City model built by scripts/twin/build-taipei-city.mjs from
 * OpenStreetMap. Units are metres around Taipei Main Station: x east,
 * z south, y up. Buildings are not in the index: they stream in as tiles.
 */
export type LineKind = "metro" | "tra" | "hsr";

export type CityLine = {
  /** Train service, e.g. "O-LZ" (中和新蘆線, 蘆洲 branch). */
  id: string;
  /** The line as riders know it (legend entry, TDX LineID), e.g. "O". */
  group: string;
  kind: LineKind;
  name: string;
  color: string;
  /** Track centreline, flat [x0, z0, x1, z1, …]. */
  pts: number[];
  /** Stations in order along the line; `s` = distance from the line's start (m). */
  stations: { name: string; ref: string; s: number }[];
  /** Terminal names for trains moving towards increasing / decreasing s. */
  towards: { forward: string; backward: string };
};

export type CityStation = {
  name: string;
  kinds: LineKind[];
  x: number;
  z: number;
  district: string | null;
};

export type CityDistrict = {
  name: string;
  en: string;
  areaKm2: number;
  buildings: number;
  /** Where to put the name: a point well inside the district. */
  label: [number, number];
  /** Outer rings, flat [x0, z0, …], counter-clockwise from above. */
  rings: number[][];
};

/** [i, j, building count, tallest (m)]: tile covering x ∈ [i·size, (i+1)·size), z likewise. */
export type TileEntry = [number, number, number, number];

export type CityIndex = {
  name: string;
  origin: { lat: number; lon: number };
  attribution: string;
  osmTimestamp?: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  tileSize: number;
  tiles: TileEntry[];
  districts: CityDistrict[];
  lines: CityLine[];
  stations: CityStation[];
};

// NEXT_PUBLIC_BASE_PATH 在 next.config.ts 中依部署環境設定：
// GitHub Pages 專案網站例如 "/TransitVerse"，本機或根網域則是空字串。
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const CITY_BASE = `${BASE_PATH}/data/twin/taipei`;

export const tileUrl = (i: number, j: number) =>
  `${CITY_BASE}/t/${i}_${j}.bin`;

/** Fetched on demand (not bundled): the page shell renders first. */
export async function loadCity(signal?: AbortSignal): Promise<CityIndex> {
  const res = await fetch(`${CITY_BASE}/index.json`, { signal });

  if (!res.ok) {
    throw new Error(`city data: HTTP ${res.status}`);
  }

  return res.json() as Promise<CityIndex>;
}
