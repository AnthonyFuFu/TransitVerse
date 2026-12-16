#!/usr/bin/env node
/**
 * Build the simplified 3D city data for the Twin page: buildings, rail lines
 * and stations around Taipei Main Station, from OpenStreetMap (ODbL).
 *
 *   node scripts/twin/build-taipei-main.mjs [--cache <dir>]
 *
 * Downloads once from the Overpass API (with retry/backoff; reuses files in the
 * cache dir if present), then writes public/data/twin/taipei-main.json.
 * The page only ever reads that static file — it never calls Overpass itself,
 * as the OSM usage policy asks.
 */
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("public/data/twin/taipei-main.json");
const cacheArg = process.argv.indexOf("--cache");
const CACHE = path.resolve(cacheArg > 0 ? process.argv[cacheArg + 1] : ".cache/osm-taipei-main");

/** Taipei Main Station (TRA), the model origin. */
const ORIGIN = { lat: 25.04775, lon: 121.51706 };
const BUILDING_RADIUS = 700; // metres
const RAIL_RADIUS = 2400;

/* ------------------------------------------------------------- projection */
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
/** lat/lon → local metres: x east, z south (three.js: y up, so north is −z). */
const project = ({ lat, lon }) => [(lon - ORIGIN.lon) * M_PER_DEG_LON, -(lat - ORIGIN.lat) * M_PER_DEG_LAT];
function bbox(radius) {
  const dLat = radius / M_PER_DEG_LAT;
  const dLon = radius / M_PER_DEG_LON;
  return [ORIGIN.lat - dLat, ORIGIN.lon - dLon, ORIGIN.lat + dLat, ORIGIN.lon + dLon].map((n) => n.toFixed(5)).join(",");
}

/* --------------------------------------------------------------- download */
async function overpass(name, query) {
  const file = path.join(CACHE, `${name}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  fs.mkdirSync(CACHE, { recursive: true });
  for (let attempt = 0, wait = 15; attempt < 6; attempt++, wait *= 2) {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "TransitVerse-dev/0.1" },
      body: new URLSearchParams({ data: query }),
    });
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

const B = bbox(BUILDING_RADIUS);
const R = bbox(RAIL_RADIUS);
const buildingsRaw = await overpass("buildings", `[out:json][timeout:120];(way["building"](${B});relation["building"](${B}););out geom;`);
const routesRaw = await overpass("routes", `[out:json][timeout:180];rel["route"~"^(subway|train)$"](${R});out geom(${R});`);
const stationsRaw = await overpass("stations", `[out:json][timeout:60];node["railway"="station"](${R});out;`);

/* ------------------------------------------------------------- geometry */
const r1 = (n) => Math.round(n * 10) / 10;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
/** Ramer–Douglas–Peucker, for open polylines. */
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)];
  let best = -1, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], a, b);
    if (d > best) [best, at] = [d, i];
  }
  if (best <= tol) return [a, b];
  return [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
}
function segDist(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
/** Join way pieces end to end into one line, flipping pieces as needed. */
function chain(pieces, maxGap) {
  const lines = [];
  let cur = null;
  let count = 0; // pieces in `cur`
  for (const piece of pieces) {
    if (piece.length < 2) continue;
    if (!cur) {
      cur = [...piece];
      count = 1;
      continue;
    }
    const end = cur.at(-1);
    const options = [
      { d: dist(end, piece[0]), p: piece, flipCur: false },
      { d: dist(end, piece.at(-1)), p: [...piece].reverse(), flipCur: false },
      { d: dist(cur[0], piece[0]), p: piece, flipCur: true },
      { d: dist(cur[0], piece.at(-1)), p: [...piece].reverse(), flipCur: true },
    ].sort((a, b) => a.d - b.d);
    // The first piece's direction is unknown until the second arrives: only then may it flip.
    const o = options.find((x) => !x.flipCur || count === 1);
    if (o.d > maxGap) {
      lines.push(cur);
      cur = [...piece];
      count = 1;
      continue;
    }
    if (o.flipCur) cur.reverse();
    cur.push(...o.p.slice(o.d < 0.5 ? 1 : 0));
    count += 1;
  }
  if (cur) lines.push(cur);
  const len = (l) => l.slice(1).reduce((s, p, i) => s + dist(l[i], p), 0);
  return lines.sort((a, b) => len(b) - len(a))[0] ?? [];
}

/* ------------------------------------------------------------ buildings */
// Deterministic "random" height for buildings without height data, by type.
const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261);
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

const buildings = [];
for (const el of buildingsRaw.elements) {
  if (el.tags?.["building:part"]) continue;
  let ring;
  if (el.type === "way") ring = el.geometry?.map(project);
  else ring = chain(el.members.filter((m) => m.role === "outer" && m.geometry?.length).map((m) => m.geometry.map(project)), 2);
  if (!ring || ring.length < 4) continue;
  if (dist(ring[0], ring.at(-1)) < 0.5) ring = ring.slice(0, -1);
  const centre = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
  if (Math.hypot(...centre) > BUILDING_RADIUS) continue;
  let pts = simplify([...ring, ring[0]], 0.5).slice(0, -1).map(([x, z]) => [r1(x), r1(z)]);
  if (pts.length < 3) continue;
  const area = signedArea(pts);
  if (Math.abs(area) < 20) continue; // kiosks, sheds
  // Counter-clockwise seen from above (x east, z south → negative shoelace area).
  if (area > 0) pts = pts.reverse();
  const { h, est } = heightOf(el.tags ?? {}, el.id);
  buildings.push({ h: r1(h), ...(est ? { est: 1 } : {}), p: pts.flat() });
}

/* ---------------------------------------------------------------- lines */
const LINE_STYLE = {
  BL: { kind: "metro", name: "板南線", color: "#0070bd" },
  R: { kind: "metro", name: "淡水信義線", color: "#e3002c" },
  G: { kind: "metro", name: "松山新店線", color: "#008659" },
  O: { kind: "metro", name: "中和新蘆線", color: "#f8b61c" },
  A: { kind: "metro", name: "機場捷運", color: "#8246af" },
  TRA: { kind: "tra", name: "臺鐵縱貫線", color: "#9aa8c8" },
  HSR: { kind: "hsr", name: "台灣高鐵", color: "#ff7a2f" },
};
function lineKey(tags) {
  if (tags.route === "subway") return LINE_STYLE[tags.ref] ? tags.ref : null;
  if (/高鐵/.test(tags.network ?? "") || /高鐵/.test(tags.name ?? "")) return "HSR";
  return "TRA";
}
const candidates = {};
for (const rel of routesRaw.elements) {
  const key = lineKey(rel.tags);
  if (!key) continue;
  // With out geom(bbox), points outside the box come back as null: split ways there.
  const pieces = rel.members
    .filter((m) => m.type === "way" && (m.role === "" || m.role === "forward" || m.role === "backward") && m.geometry?.length)
    .flatMap((m) => {
      const runs = [[]];
      for (const g of m.geometry) {
        if (g) runs.at(-1).push(project(g));
        else if (runs.at(-1).length) runs.push([]);
      }
      return runs.filter((r) => r.length >= 2);
    });
  const line = chain(pieces, 60).filter((p) => Math.hypot(...p) <= RAIL_RADIUS * 1.05);
  const length = line.slice(1).reduce((s, p, i) => s + dist(line[i], p), 0);
  if (!candidates[key] || length > candidates[key].length) candidates[key] = { line, length, rel };
}

const stationNodes = stationsRaw.elements.map((n) => ({
  name: n.tags.name,
  refs: (n.tags["railway:ref"] ?? n.tags.ref ?? "").split(";").filter(Boolean),
  network: n.tags.network ?? "",
  kind: n.tags.station === "subway" ? "metro" : /高鐵/.test(n.tags.network ?? "") ? "hsr" : "tra",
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

const lines = [];
for (const [key, { line }] of Object.entries(candidates)) {
  const style = LINE_STYLE[key];
  const pts = simplify(line, 1.5);
  const stops = stationNodes
    .filter((st) => st.kind === style.kind && (style.kind !== "metro" || st.refs.some((r) => r.startsWith(key) && /\d/.test(r.slice(key.length, key.length + 1)))))
    .filter((st) => style.kind !== "metro" || key !== "A" || /桃園/.test(st.network))
    .filter((st) => style.kind !== "metro" || key === "A" || !/桃園/.test(st.network))
    .map((st) => ({ st, ...locate(pts, st.at) }))
    .filter((x) => x.d < 250)
    .sort((a, b) => a.s - b.s)
    .map(({ st, s }) => ({
      name: st.name,
      ref: st.refs.find((r) => style.kind !== "metro" || r.startsWith(key)) ?? "",
      s: r1(s),
    }));
  lines.push({ id: key, ...style, pts: pts.flatMap(([x, z]) => [r1(x), r1(z)]), stations: stops });
}

/** One label per station complex: 臺北 (TRA/HSR) and 台北車站 (MRT) are the same place. */
const labelOf = (st) => {
  const name = st.name.replace(/^臺/, "台");
  if (/桃園/.test(st.network)) return `${name}（機捷）`;
  return name === "台北" ? "台北車站" : name;
};
const stations = [];
for (const st of stationNodes) {
  const label = labelOf(st);
  const near = stations.find((s) => s.name === label && Math.hypot(s.x - st.at[0], s.z - st.at[1]) < 400);
  if (near) {
    near.kinds = [...new Set([...near.kinds, st.kind])];
    continue;
  }
  stations.push({ name: label, kinds: [st.kind], x: r1(st.at[0]), z: r1(st.at[1]) });
}

const out = {
  name: "台北車站周邊",
  origin: ORIGIN,
  buildingRadius: BUILDING_RADIUS,
  railRadius: RAIL_RADIUS,
  attribution: "© OpenStreetMap contributors（ODbL）",
  osmTimestamp: buildingsRaw.osm3s?.timestamp_osm_base,
  buildings,
  lines,
  stations,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
const est = buildings.filter((b) => b.est).length;
console.log(`buildings ${buildings.length} (${est} estimated heights), lines ${lines.map((l) => `${l.id}:${l.stations.length}`).join(" ")}, stations ${stations.length}`);
console.log(`wrote ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
