import type { Vec3 } from "./types";

export type V3 = [number, number, number];

export const EPS = 1e-6;

export const add = (a: Vec3, b: Vec3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const distance = (a: Vec3, b: Vec3) => length(sub(a, b));
export const normalize = (a: Vec3): V3 => {
  const len = length(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};
export const lerp = (a: Vec3, b: Vec3, t: number): V3 => add(a, scale(sub(b, a), t));
export const same = (a: Vec3, b: Vec3, eps = EPS) => distance(a, b) <= eps;

export type Ray = { origin: Vec3; dir: Vec3 };

/** Closest point on the infinite line (p, d) to a ray. Null when nearly parallel. */
export function closestOnLineToRay(p: Vec3, d: Vec3, ray: Ray): { point: V3; t: number } | null {
  const w = sub(p, ray.origin);
  const a = dot(d, d);
  const b = dot(d, ray.dir);
  const c = dot(ray.dir, ray.dir);
  const e = dot(d, w);
  const f = dot(ray.dir, w);
  const denom = a * c - b * b;
  if (Math.abs(denom) < 1e-10) return null;
  const t = (b * f - c * e) / denom;
  return { point: add(p, scale(d, t)), t };
}

/** Closest point on segment [a, b] to a ray. */
export function closestOnSegmentToRay(a: Vec3, b: Vec3, ray: Ray): V3 {
  const d = sub(b, a);
  const hit = closestOnLineToRay(a, d, ray);
  if (!hit) return [...a] as V3;
  const t = Math.min(1, Math.max(0, hit.t));
  return add(a, scale(d, t));
}

export function intersectRayPlane(ray: Ray, origin: Vec3, normal: Vec3): V3 | null {
  const denom = dot(normal, ray.dir);
  if (Math.abs(denom) < 1e-9) return null;
  const t = dot(sub(origin, ray.origin), normal) / denom;
  if (t < 0) return null;
  return add(ray.origin, scale(ray.dir, t));
}

/** Two unit axes spanning the plane with this normal; horizontal planes use world X/Z. */
export function planeAxes(normal: Vec3): { u: V3; v: V3 } {
  if (Math.abs(normal[1]) > 0.999) {
    return { u: [1, 0, 0], v: normal[1] > 0 ? [0, 0, -1] : [0, 0, 1] };
  }
  const u = normalize(cross([0, 1, 0], normal));
  return { u, v: cross(normal, u) };
}
