import { loopsOf, type Face, type Loop, type ModelDoc, type Vec3 } from "./types";
import { dot, normalize, planeAxes, sub, type V3 } from "./vec";

export function loopPoints(doc: ModelDoc, loop: Loop): Vec3[] {
  return loop.map((id) => doc.vertices[id].p);
}

export function facePoints(doc: ModelDoc, face: Face): Vec3[] {
  return loopPoints(doc, face.loop);
}

/** Newell's method: robust normal for any planar polygon, convex or not. */
export function polygonNormal(points: readonly Vec3[]): V3 {
  const n: V3 = [0, 0, 0];
  for (let i = 0; i < points.length; i++) {
    const c = points[i];
    const d = points[(i + 1) % points.length];
    n[0] += (c[1] - d[1]) * (c[2] + d[2]);
    n[1] += (c[2] - d[2]) * (c[0] + d[0]);
    n[2] += (c[0] - d[0]) * (c[1] + d[1]);
  }
  return normalize(n);
}

export function faceNormal(doc: ModelDoc, face: Face): V3 {
  return polygonNormal(facePoints(doc, face));
}

/** Map points into 2D coordinates of a plane, using a shared origin and axes. */
export function toPlane2D(points: readonly Vec3[], origin: Vec3, normal: Vec3): [number, number][] {
  const { u, v } = planeAxes(normal);
  return points.map((p) => {
    const d = sub(p, origin);
    return [dot(d, u), dot(d, v)];
  });
}

/** Even-odd test; points exactly on the boundary count as outside. */
export function pointInPolygon2D([x, y]: [number, number], poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    // On-segment check (collinear and within bounds) → boundary → outside.
    const crossZ = (xj - xi) * (y - yi) - (yj - yi) * (x - xi);
    if (
      Math.abs(crossZ) < 1e-9 &&
      x >= Math.min(xi, xj) - 1e-9 &&
      x <= Math.max(xi, xj) + 1e-9 &&
      y >= Math.min(yi, yj) - 1e-9 &&
      y <= Math.max(yi, yj) + 1e-9
    ) {
      return false;
    }
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether all points lie on one plane (within tolerance); returns its normal. */
export function planeOf(points: readonly Vec3[], tolerance = 1e-4): V3 | null {
  if (points.length < 3) return null;
  const n = polygonNormal(points);
  if (Math.hypot(...n) < 0.5) return null;
  const ok = points.every((p) => Math.abs(dot(sub(p, points[0]), n)) <= tolerance);
  return ok ? n : null;
}

/** Ids of edges that border at least one face (outer loop or hole). */
export function faceBoundEdges(doc: ModelDoc): Set<string> {
  const keys = new Set<string>();
  for (const face of Object.values(doc.faces)) {
    for (const loop of loopsOf(face)) {
      loop.forEach((a, i) => {
        const b = loop[(i + 1) % loop.length];
        keys.add(a < b ? `${a}|${b}` : `${b}|${a}`);
      });
    }
  }
  const ids = new Set<string>();
  for (const e of Object.values(doc.edges)) {
    if (keys.has(e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`)) ids.add(e.id);
  }
  return ids;
}

export function boundsOf(doc: ModelDoc): { min: V3; max: V3 } | null {
  const vertices = Object.values(doc.vertices);
  if (vertices.length === 0) return null;
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const { p } of vertices) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], p[i]);
      max[i] = Math.max(max[i], p[i]);
    }
  }
  return { min, max };
}

