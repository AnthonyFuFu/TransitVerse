#!/usr/bin/env node
/**
 * Build the Taipei City model for the Twin page from OpenStreetMap (ODbL):
 * the 12 districts, every building (as streamable tiles), and the rail
 * network (Taipei / New Taipei Metro, TRA, HSR) with its stations.
 *
 *   node scripts/twin/build-taipei-city.mjs [--cache <dir>] [--offline]
 *
 * Downloads once from the Overpass API (with retry/backoff; reuses files in
 * the cache dir), then writes
 *   public/data/twin/taipei/index.json        districts, lines, stations, tile list
 *   public/data/twin/taipei/t/<i>_<j>.bin     buildings, one 500 m tile each
 * The page only reads these static files; it never calls Overpass itself.
 *
 * Tile format (little-endian):
 *   u32 building count, then per building:
 *   u16 vertex count n, u16 height in dm (top bit: height was estimated),
 *   n × (i16 x, i16 z) in dm relative to the tile's corner (i·size, j·size).
 *   Footprints are counter-clockwise seen from above.
 */
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = path.resolve("public/data/twin/taipei");
const cacheArg = process.argv.indexOf("--cache");
const CACHE = path.resolve(cacheArg > 0 ? process.argv[cacheArg + 1] : ".cache/osm-taipei");
/** Use only what is cached (missing building files are skipped): for quick trial builds. */
const OFFLINE = process.argv.includes("--offline");

/** Taipei Main Station (TRA), the model origin. */
const ORIGIN = { lat: 25.04775, lon: 121.51706 };
const TILE = 500; // metres
/** Rail network box: Taipei City plus the New Taipei lines around it. */
const RAIL_BBOX = "24.94,121.42,25.23,121.70";

/* ------------------------------------------------------------- projection */
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
/** lat/lon → local metres: x east, z south (three.js: y up, so north is −z). */
const project = ({ lat, lon }) => [(lon - ORIGIN.lon) * M_PER_DEG_LON, -(lat - ORIGIN.lat) * M_PER_DEG_LAT];

/* --------------------------------------------------------------- download */
async function overpass(name, query) {
  const file = path.join(CACHE, `${name}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  if (OFFLINE) {
    console.warn(`${name}: not cached, skipped (--offline)`);
    return { elements: [] };
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (let attempt = 0, wait = 20; attempt < 7; attempt++, wait *= 2) {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "TransitVerse-dev/0.1" },
      body: new URLSearchParams({ data: query }),
    }).catch((e) => ({ ok: false, status: String(e), text: async () => "" }));
    const text = await res.text();
    if (res.ok && text.startsWith("{")) {
      fs.writeFileSync(file, text);
      return JSON.parse(text);
    }
    console.warn(`${name}: HTTP ${res.status}, retrying in ${wait}s`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
  throw new Error(`Overpass download failed: ${name}`);
}

const TAIPEI = 'area["name"="臺北市"]["admin_level"="4"]->.a;';
const districtsRaw = await overpass("districts", `[out:json][timeout:300];${TAIPEI}rel["admin_level"="7"]["boundary"="administrative"](area.a);out geom;`);
const routesRaw = await overpass("routes", `[out:json][timeout:300];rel["route"~"^(subway|train|light_rail|monorail)$"](${RAIL_BBOX});out geom(${RAIL_BBOX});`);
const stationsRaw = await overpass("stations", `[out:json][timeout:300];(node["railway"="station"](${RAIL_BBOX});node["public_transport"="station"](${RAIL_BBOX}););out;`);
const buildingsRaw = [];
for (const d of districtsRaw.elements) {
  const area = 3600000000 + d.id;
  buildingsRaw.push(
    await overpass(`b/${d.id}`, `[out:json][timeout:600];area(${area})->.d;(way["building"](area.d);rel["building"](area.d););out geom;`),
  );
}

/* ------------------------------------------------------------- geometry */
const r1 = (n) => Math.round(n * 10) / 10;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const polylineLength = (l) => l.slice(1).reduce((s, p, i) => s + dist(l[i], p), 0);
function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
function segDist(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
/** Ramer–Douglas–Peucker for open polylines (iterative: district borders are long). */
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop();
    let best = -1, at = 0;
    for (let i = i0 + 1; i < i1; i++) {
      const d = segDist(pts[i], pts[i0], pts[i1]);
      if (d > best) [best, at] = [d, i];
    }
    if (best > tol) {
      keep[at] = 1;
      stack.push([i0, at], [at, i1]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
const simplifyRing = (ring, tol) => simplify([...ring, ring[0]], tol).slice(0, -1);

function pointInRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Join way pieces end to end into one line, in any member order: grow a line
 * from each end with the nearest remaining piece (flipped as needed) while
 * the gap is under maxGap. Returns the longest line found.
 */
function chain(pieces, maxGap) {
  const left = pieces.filter((p) => p.length >= 2).map((p) => [...p]);
  const lines = [];
  while (left.length) {
    const line = left.shift();
    for (;;) {
      let best = null;
      left.forEach((p, i) => {
        const options = [
          { d: dist(line.at(-1), p[0]), atEnd: true, flip: false },
          { d: dist(line.at(-1), p.at(-1)), atEnd: true, flip: true },
          { d: dist(line[0], p.at(-1)), atEnd: false, flip: false },
          { d: dist(line[0], p[0]), atEnd: false, flip: true },
        ];
        for (const o of options) if (o.d <= maxGap && (!best || o.d < best.d)) best = { ...o, i };
      });
      if (!best) break;
      let [p] = left.splice(best.i, 1);
      if (best.flip) p = p.reverse();
      const skip = best.d < 0.5 ? 1 : 0;
      if (best.atEnd) line.push(...p.slice(skip));
      else line.unshift(...p.slice(0, p.length - skip));
    }
    lines.push(line);
  }
  return lines.sort((a, b) => polylineLength(b) - polylineLength(a))[0] ?? [];
}

/** Assemble closed rings from unordered ways (multipolygon outers), matching endpoints exactly. */
function rings(ways) {
  const key = (g) => `${g.lat},${g.lon}`;
  const open = ways.filter((w) => w.length >= 2).map((w) => [...w]);
  const out = [];
  while (open.length) {
    const ring = open.pop();
    for (let guard = 0; key(ring[0]) !== key(ring.at(-1)) && guard < 10000; guard++) {
      const end = key(ring.at(-1));
      const i = open.findIndex((w) => key(w[0]) === end || key(w.at(-1)) === end);
      if (i < 0) break; // broken ring (clipped data): keep what we have
      const [w] = open.splice(i, 1);
      ring.push(...(key(w[0]) === end ? w : [...w].reverse()).slice(1));
    }
    if (ring.length >= 4) out.push(ring.map(project).slice(0, -1));
  }
  return out;
}

/** Approximate pole of inaccessibility: the inside point farthest from the border (for labels). */
function labelPoint(rs) {
  const outer = rs.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a));
  const xs = outer.map((p) => p[0]), zs = outer.map((p) => p[1]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  let best = { d: -1, p: [(x0 + x1) / 2, (z0 + z1) / 2] };
  for (let i = 0; i <= 40; i++) {
    for (let j = 0; j <= 40; j++) {
      const p = [x0 + ((x1 - x0) * i) / 40, z0 + ((z1 - z0) * j) / 40];
      if (!pointInRing(p, outer)) continue;
      let d = Infinity;
      for (let k = 0; k < outer.length; k++) d = Math.min(d, segDist(p, outer[k], outer[(k + 1) % outer.length]));
      if (d > best.d) best = { d, p };
    }
  }
  return best.p.map(r1);
}

/* ------------------------------------------------------------ districts */
const districts = districtsRaw.elements
  .map((rel) => {
    const outer = rings(rel.members.filter((m) => m.type === "way" && m.role !== "inner" && m.geometry).map((m) => m.geometry));
    const rs = outer.map((r) => simplifyRing(r, 6)).filter((r) => r.length >= 3);
    const ccw = rs.map((r) => (signedArea(r) > 0 ? [...r].reverse() : r));
    return {
      name: rel.tags.name,
      en: (rel.tags["name:en"] ?? "").replace(/ District$/, ""),
      rings: ccw,
      areaKm2: Math.round(ccw.reduce((s, r) => s + Math.abs(signedArea(r)), 0) / 1e4) / 100,
      label: labelPoint(ccw),
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
const districtAt = (p) => districts.find((d) => d.rings.some((r) => pointInRing(p, r)))?.name ?? null;

/* ------------------------------------------------------------ buildings */
// Deterministic "random" height for buildings without height data, by type.
const hash = (s) => [...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const typical = {
  house: [7, 13], residential: [12, 30], apartments: [18, 45], commercial: [12, 36], office: [25, 60],
  hotel: [25, 60], hospital: [18, 45], retail: [8, 20], roof: [4, 6], service: [4, 8], industrial: [8, 14],
};
function heightOf(tags, id) {
  const h = parseFloat(tags.height);
  if (h > 0) return { h, est: false };
  const levels = parseFloat(tags["building:levels"]);
  if (levels > 0) return { h: levels * 3.3 + (tags.building === "roof" ? 0 : 1), est: false };
  const [lo, hi] = typical[tags.building] ?? [9, 24];
  return { h: lo + ((hash(id) % 1000) / 1000) * (hi - lo), est: true };
}

const seen = new Set();
const tiles = new Map(); // "i_j" → buildings
const perDistrict = new Map();
let estimated = 0;
let total = 0;
for (const raw of buildingsRaw) {
  for (const el of raw.elements) {
    const id = `${el.type}/${el.id}`;
    if (seen.has(id) || el.tags?.["building:part"]) continue;
    seen.add(id);
    let ring;
    if (el.type === "way") {
      ring = el.geometry?.map(project);
      if (ring && dist(ring[0], ring.at(-1)) < 0.5) ring = ring.slice(0, -1);
    } else {
      const outer = rings(el.members.filter((m) => m.type === "way" && m.role === "outer" && m.geometry).map((m) => m.geometry));
      ring = outer.sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)))[0];
    }
    if (!ring || ring.length < 3) continue;
    let pts = simplifyRing(ring, 0.5).map(([x, z]) => [r1(x), r1(z)]);
    if (pts.length < 3 || pts.length > 4000) continue;
    const area = signedArea(pts);
    if (Math.abs(area) < 20) continue; // kiosks, sheds
    if (area > 0) pts = pts.reverse(); // counter-clockwise from above (z south → negative area)
    const centre = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
    const { h, est } = heightOf(el.tags ?? {}, el.id);
    const key = `${Math.floor(centre[0] / TILE)}_${Math.floor(centre[1] / TILE)}`;
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push({ h, est, pts });
    const district = districtAt(centre);
    if (district) perDistrict.set(district, (perDistrict.get(district) ?? 0) + 1);
    if (est) estimated++;
    total++;
  }
}

fs.rmSync(path.join(OUT_DIR, "t"), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT_DIR, "t"), { recursive: true });
const tileList = [];
let tileBytes = 0;
for (const [key, list] of tiles) {
  const [i, j] = key.split("_").map(Number);
  const [ox, oz] = [i * TILE, j * TILE];
  const size = 4 + list.reduce((s, b) => s + 4 + b.pts.length * 4, 0);
  const buf = Buffer.alloc(size);
  let o = buf.writeUInt32LE(list.length, 0);
  let maxH = 0;
  for (const b of list) {
    const dm = Math.min(0x7fff, Math.round(b.h * 10));
    o = buf.writeUInt16LE(b.pts.length, o);
    o = buf.writeUInt16LE(dm | (b.est ? 0x8000 : 0), o);
    for (const [x, z] of b.pts) {
      o = buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((x - ox) * 10))), o);
      o = buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((z - oz) * 10))), o);
    }
    maxH = Math.max(maxH, b.h);
  }
  fs.writeFileSync(path.join(OUT_DIR, "t", `${key}.bin`), buf);
  tileBytes += size;
  tileList.push([i, j, list.length, Math.round(maxH)]);
}
tileList.sort((a, b) => a[1] - b[1] || a[0] - b[0]);

/* ---------------------------------------------------------------- lines */
/*
 * One entry per train service. Branches are their own services sharing a
 * `group` (the line as riders know it): trunk sections then carry trains of
 * both, as in reality. `pick` chooses among OSM route relations; the longest
 * geometry wins (relations exist per direction).
 */
const SERVICES = [
  { id: "BL", group: "BL", kind: "metro", name: "板南線", color: "#0070bd", pick: (t) => t.route === "subway" && t.ref === "BL" },
  { id: "BR", group: "BR", kind: "metro", name: "文湖線", color: "#c48c31", pick: (t) => t.route === "subway" && t.ref === "BR" },
  { id: "R", group: "R", kind: "metro", name: "淡水信義線", color: "#e3002c", pick: (t) => t.ref === "R" && /淡水線-信義線/.test(t.name) },
  { id: "R-XB", group: "R", kind: "metro", name: "新北投支線", color: "#fd92a3", pick: (t) => /新北投支線/.test(t.name ?? "") },
  { id: "G", group: "G", kind: "metro", name: "松山新店線", color: "#008659", pick: (t) => t.ref === "G" && /松山新店線/.test(t.name) },
  { id: "G-XBT", group: "G", kind: "metro", name: "小碧潭支線", color: "#cfdb00", pick: (t) => /小碧潭支線/.test(t.name ?? "") },
  { id: "O-HL", group: "O", kind: "metro", name: "中和新蘆線（迴龍）", color: "#f8b61c", pick: (t) => t.ref === "O" && /迴龍/.test(t.name) },
  { id: "O-LZ", group: "O", kind: "metro", name: "中和新蘆線（蘆洲）", color: "#f8b61c", pick: (t) => t.ref === "O" && /蘆洲/.test(t.name) },
  { id: "Y", group: "Y", kind: "metro", name: "環狀線", color: "#fedb00", pick: (t) => t.route === "subway" && t.ref === "Y" },
  { id: "A", group: "A", kind: "metro", name: "機場捷運", color: "#8246af", pick: (t) => t.ref === "A" && /普通車/.test(t.name) },
  { id: "V", group: "V", kind: "metro", name: "淡海輕軌", color: "#e4572e", pick: (t) => t.ref === "V" && /紅樹林-崁頂|紅樹林 ?- ?崁頂/.test(t.name) },
  { id: "K", group: "K", kind: "metro", name: "安坑輕軌", color: "#c6a87c", pick: (t) => t.ref === "K" },
  { id: "TRA", group: "TRA", kind: "tra", name: "臺鐵縱貫線", color: "#9aa8c8", pick: (t) => t.route === "train" && /區間 11\d\d/.test(t.name ?? "") },
  // OSM lacks the HSR ways between 松山 and 南港 (they share the TRA tunnel): bridge the gap straight.
  { id: "HSR", group: "HSR", kind: "hsr", name: "台灣高鐵", color: "#ff7a2f", maxGap: 3000, pick: (t) => /台灣高鐵 \d+ 南港->左營/.test(t.name ?? "") },
];
/** Direction names where the line runs past the model's edge: by which end is further east. */
const ENDS = {
  A: { east: "台北車站", west: "機場" },
  TRA: { east: "松山・基隆", west: "板橋・新竹" },
  HSR: { east: "南港", west: "板橋・左營" },
};

const stationNodes = stationsRaw.elements
  .filter((n) => n.tags.railway === "station" && n.tags.name)
  .map((n) => ({
    name: n.tags.name,
    refs: (n.tags["railway:ref"] ?? n.tags.ref ?? "").split(";").map((r) => r.trim()).filter(Boolean),
    network: n.tags.network ?? "",
    kind: n.tags.station === "subway" || n.tags.station === "light_rail" ? "metro" : /高鐵/.test(`${n.tags.network}${n.tags.operator}`) ? "hsr" : "tra",
    at: project(n),
  }));

/** Arc length along a polyline of the point closest to p, and how far p is from it. */
function locate(line, p) {
  let best = { d: Infinity, s: 0 }, s = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const seg = dist(a, b);
    const t = seg ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (seg * seg))) : 0;
    const q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    const d = dist(p, q);
    if (d < best.d) best = { d, s: s + t * seg };
    s += seg;
  }
  return best;
}

const servesStation = (svc, st) => {
  if (st.kind !== svc.kind) return false;
  if (svc.kind !== "metro") return true;
  const airport = /桃園/.test(st.network);
  if (airport !== (svc.group === "A")) return false;
  return st.refs.some((r) => r.startsWith(svc.group) && /\d/.test(r[svc.group.length] ?? ""));
};

const lines = [];
for (const svc of SERVICES) {
  let best = null;
  for (const rel of routesRaw.elements) {
    if (!svc.pick(rel.tags)) continue;
    // With out geom(bbox), points outside the box come back as null: split ways there.
    const pieces = rel.members
      .filter((m) => m.type === "way" && ["", "forward", "backward"].includes(m.role) && m.geometry?.length)
      .flatMap((m) => {
        const runs = [[]];
        for (const g of m.geometry) {
          if (g) runs.at(-1).push(project(g));
          else if (runs.at(-1).length) runs.push([]);
        }
        return runs.filter((r) => r.length >= 2);
      });
    const line = chain(pieces, svc.maxGap ?? 60);
    const length = polylineLength(line);
    if (!best || length > best.length) best = { line, length };
  }
  if (!best) {
    console.warn(`no route for ${svc.id}`);
    continue;
  }
  const pts = simplify(best.line, 2);
  const stops = stationNodes
    .filter((st) => servesStation(svc, st))
    .map((st) => ({ st, ...locate(pts, st.at) }))
    .filter((x) => x.d < 250)
    .sort((a, b) => a.s - b.s)
    .filter((x, i, all) => i === 0 || x.st.name !== all[i - 1].st.name) // duplicate nodes per platform
    .map(({ st, s }) => ({
      name: st.name.replace(/^臺北$/, "台北"),
      ref: st.refs.find((r) => svc.kind !== "metro" || r.startsWith(svc.group)) ?? "",
      s: r1(s),
    }));
  let towards = { forward: stops.at(-1)?.name, backward: stops[0]?.name };
  if (ENDS[svc.id]) {
    const eastward = pts.at(-1)[0] > pts[0][0];
    towards = eastward ? { forward: ENDS[svc.id].east, backward: ENDS[svc.id].west } : { forward: ENDS[svc.id].west, backward: ENDS[svc.id].east };
  }
  const { pick: _pick, maxGap: _gap, ...style } = svc;
  void _pick;
  void _gap;
  lines.push({ ...style, towards, pts: pts.flatMap(([x, z]) => [r1(x), r1(z)]), stations: stops });
}

/* ------------------------------------------------------------- stations */
/** One label per station complex: 臺北 (TRA/HSR) and 台北車站 (MRT) are the same place. */
const labelOf = (st) => {
  const name = st.name.replace(/^臺/, "台");
  if (/桃園/.test(st.network)) return `${name}（機捷）`;
  return name === "台北" ? "台北車站" : name;
};
const stations = [];
for (const st of stationNodes) {
  // Only stations some modelled line stops at.
  const served = lines.some((l) => l.stations.some((s) => s.name === st.name.replace(/^臺北$/, "台北")) && servesStation(l, st));
  if (!served) continue;
  const label = labelOf(st);
  const near = stations.find((s) => s.name === label && Math.hypot(s.x - st.at[0], s.z - st.at[1]) < 400);
  if (near) {
    near.kinds = [...new Set([...near.kinds, st.kind])];
    continue;
  }
  stations.push({ name: label, kinds: [st.kind], x: r1(st.at[0]), z: r1(st.at[1]), district: districtAt(st.at) });
}

/* ----------------------------------------------------------------- write */
const allPts = districts.flatMap((d) => d.rings.flat());
const bounds = {
  minX: Math.floor(Math.min(...allPts.map((p) => p[0]))),
  maxX: Math.ceil(Math.max(...allPts.map((p) => p[0]))),
  minZ: Math.floor(Math.min(...allPts.map((p) => p[1]))),
  maxZ: Math.ceil(Math.max(...allPts.map((p) => p[1]))),
};
const index = {
  name: "臺北市",
  origin: ORIGIN,
  attribution: "© OpenStreetMap contributors（ODbL）",
  osmTimestamp: buildingsRaw[0]?.osm3s?.timestamp_osm_base,
  bounds,
  tileSize: TILE,
  tiles: tileList,
  districts: districts.map((d) => ({
    name: d.name,
    en: d.en,
    areaKm2: d.areaKm2,
    buildings: perDistrict.get(d.name) ?? 0,
    label: d.label,
    rings: d.rings.map((r) => r.flatMap(([x, z]) => [r1(x), r1(z)])),
  })),
  lines,
  stations,
};
fs.writeFileSync(path.join(OUT_DIR, "index.json"), JSON.stringify(index));

console.log(`districts ${districts.map((d) => `${d.name}:${perDistrict.get(d.name) ?? 0}`).join(" ")}`);
console.log(`buildings ${total} (${estimated} estimated heights) in ${tileList.length} tiles, ${(tileBytes / 1024 / 1024).toFixed(2)} MB`);
console.log(`lines ${lines.map((l) => `${l.id}:${l.stations.length}/${Math.round(polylineLength(chunk(l.pts)) / 100) / 10}km`).join(" ")}`);
console.log(`stations ${stations.length}; index ${(fs.statSync(path.join(OUT_DIR, "index.json")).size / 1024).toFixed(0)} KB`);

function chunk(flat) {
  const out = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
}
