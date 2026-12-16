import { pointInPolygon2D, polygonNormal, toPlane2D } from "../core/geometry";
import type { Vec3 } from "../core/types";
import { cross, distance, dot, length, normalize, scale, sub, type V3 } from "../core/vec";

/**
 * Turn a triangle soup (what CSG produces) back into SketchUp-style faces:
 * weld coincident points, merge coplanar neighbouring triangles of the same
 * colour into one polygon, trace its outline and holes, and drop the extra
 * points CSG leaves along straight edges. Pure math — no three.js.
 */
export type SoupTriangle = { a: Vec3; b: Vec3; c: Vec3; color: string | null };
export type RebuiltFace = { loop: number[]; holes: number[][]; color: string | null };

const WELD = 1e-4; // metres: 0.1 mm
const PLANE_EPS = 1e-4;
const NORMAL_EPS = 1e-5;

export function meshToFaces(triangles: readonly SoupTriangle[]): { points: V3[]; faces: RebuiltFace[] } {
  // 1. Weld
  const points: V3[] = [];
  const index = new Map<string, number>();
  const weld = (p: Vec3) => {
    const key = p.map((x) => Math.round(x / WELD)).join(",");
    let i = index.get(key);
    if (i === undefined) {
      i = points.length;
      points.push([p[0], p[1], p[2]]);
      index.set(key, i);
    }
    return i;
  };

  type Tri = { v: [number, number, number]; n: V3; d: number; color: string | null };
  const tris: Tri[] = [];
  for (const t of triangles) {
    const v: [number, number, number] = [weld(t.a), weld(t.b), weld(t.c)];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    const c = cross(sub(points[v[1]], points[v[0]]), sub(points[v[2]], points[v[0]]));
    if (length(c) < 1e-10) continue;
    const n = normalize(c);
    tris.push({ v, n, d: dot(n, points[v[0]]), color: t.color });
  }

  // CSG leaves T-junctions: a point of one triangle lying on another's edge.
  // Split every triangle edge at such points so neighbours share whole edges.
  const used = [...new Set(tris.flatMap((t) => t.v))];
  const onSegment = (p: V3, a: V3, b: V3) => {
    const ab = sub(b, a);
    const t = dot(sub(p, a), ab) / dot(ab, ab);
    if (t <= 1e-6 || t >= 1 - 1e-6) return null;
    const closest: V3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
    return distance(closest, p) < WELD ? t : null;
  };
  const splitCache = new Map<string, number[]>();
  /** The chain of points from a to b, including any lying on the segment. */
  const chain = (a: number, b: number): number[] => {
    const key = `${a}>${b}`;
    let c = splitCache.get(key);
    if (!c) {
      const inner: { v: number; t: number }[] = [];
      for (const v of used) {
        if (v === a || v === b) continue;
        const t = onSegment(points[v], points[a], points[b]);
        if (t !== null) inner.push({ v, t });
      }
      c = [a, ...inner.sort((x, y) => x.t - y.t).map((x) => x.v), b];
      splitCache.set(key, c);
    }
    return c;
  };
  /** Directed sub-edges of a triangle, after splitting at T-junctions. */
  const sides = (t: Tri): [number, number][] =>
    [0, 1, 2].flatMap((k) => {
      const c = chain(t.v[k], t.v[(k + 1) % 3]);
      return c.slice(0, -1).map((x, i) => [x, c[i + 1]] as [number, number]);
    });

  // 2. Merge coplanar, same-colour neighbours (union-find over shared edges)
  const parent = tris.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const ekey = (a: number, b: number) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const byEdge = new Map<string, number[]>();
  tris.forEach((t, i) =>
    sides(t).forEach(([a, b]) => {
      const key = ekey(a, b);
      const list = byEdge.get(key);
      if (list) list.push(i);
      else byEdge.set(key, [i]);
    }),
  );
  for (const list of byEdge.values()) {
    for (let x = 0; x < list.length; x++) {
      for (let y = x + 1; y < list.length; y++) {
        const p = tris[list[x]];
        const q = tris[list[y]];
        if (p.color === q.color && dot(p.n, q.n) > 1 - NORMAL_EPS && Math.abs(p.d - q.d) < PLANE_EPS) {
          parent[find(list[x])] = find(list[y]);
        }
      }
    }
  }
  const clusters = new Map<number, Tri[]>();
  tris.forEach((t, i) => {
    const r = find(i);
    const list = clusters.get(r);
    if (list) list.push(t);
    else clusters.set(r, [t]);
  });

  // 3. Trace each cluster's boundary into loops
  type Cluster = { n: V3; color: string | null; loops: number[][] };
  const out: Cluster[] = [];
  for (const group of clusters.values()) {
    const directed = new Set<string>();
    group.forEach((t) => sides(t).forEach(([a, b]) => directed.add(`${a}>${b}`)));
    const next = new Map<number, number[]>();
    for (const e of directed) {
      const [a, b] = e.split(">").map(Number);
      if (directed.has(`${b}>${a}`)) continue;
      const list = next.get(a);
      if (list) list.push(b);
      else next.set(a, [b]);
    }
    const loops: number[][] = [];
    for (const start of [...next.keys()]) {
      while (next.get(start)?.length) {
        const loop = [start];
        let at = next.get(start)!.shift()!;
        let guard = 0;
        while (at !== start && guard++ < 100000) {
          loop.push(at);
          const options = next.get(at);
          if (!options?.length) break;
          at = options.shift()!;
        }
        if (at === start && loop.length >= 3) loops.push(loop);
      }
    }
    out.push({ n: group[0].n, color: group[0].color, loops });
  }

  // 4. Drop points that are a straight pass-through in every loop they appear in.
  const isCorner = new Set<number>();
  for (const c of out) {
    for (const loop of c.loops) {
      loop.forEach((v, i) => {
        const prev = points[loop[(i + loop.length - 1) % loop.length]];
        const nxt = points[loop[(i + 1) % loop.length]];
        const turn = cross(normalize(sub(points[v], prev)), normalize(sub(nxt, points[v])));
        if (length(turn) > 1e-6) isCorner.add(v);
      });
    }
  }
  for (const c of out) c.loops = c.loops.map((l) => l.filter((v) => isCorner.has(v))).filter((l) => l.length >= 3);

  // 5. Outer loops wind counter-clockwise about the normal, holes the other way.
  const faces: RebuiltFace[] = [];
  for (const c of out) {
    const pts = (l: number[]) => l.map((v) => points[v]);
    const outers = c.loops.filter((l) => dot(polygonNormal(pts(l)), c.n) > 0);
    const holes = c.loops.filter((l) => dot(polygonNormal(pts(l)), c.n) <= 0);
    const built = outers.map((loop) => ({ loop, holes: [] as number[][], color: c.color }));
    for (const hole of holes) {
      const centre = scale(
        pts(hole).reduce<V3>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]),
        1 / hole.length,
      );
      const host = built.find((f) => {
        const origin = points[f.loop[0]];
        return pointInPolygon2D(toPlane2D([centre], origin, c.n)[0], toPlane2D(pts(f.loop), origin, c.n));
      });
      // Stored holes run the same way as the outline (see core/operations addFace).
      if (host) host.holes.push([...hole].reverse());
    }
    faces.push(...built);
  }
  return { points, faces };
}
