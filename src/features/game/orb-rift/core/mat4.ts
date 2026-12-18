/**
 * Column-major 4×4 matrix helpers (same layout as three's Matrix4.fromArray).
 * Pure math: shared by the simulation (platform tilt) and the viewer (effect billboards).
 */
export type Mat4 = number[];
export type Vec3 = [number, number, number];

export function mul(a: Mat4, b: Mat4): Mat4 {
  const o = new Array<number>(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}

/** Chains matrices left to right: compose(A, B, C) = A·B·C. */
export const compose = (...ms: Mat4[]): Mat4 => ms.reduce(mul);

export function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const translate = (x: number, y: number, z: number): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

export const scale = (s: number, sy = s, sz = s): Mat4 => [s, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1];

export function rotX(a: number): Mat4 {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
}

export function rotZ(a: number): Mat4 {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

/** Rotation about Y, uniform scale `s` (Y scaled by `sy`), then translation. */
export function rotY(a: number, s = 1, x = 0, y = 0, z = 0, sy = s): Mat4 {
  const c = Math.cos(a), n = Math.sin(a);
  return [c * s, 0, -n * s, 0, 0, sy, 0, 0, n * s, 0, c * s, 0, x, y, z, 1];
}

/** Transforms a point by `m`. */
export const transformPoint = (m: Mat4, p: Vec3): Vec3 => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];

/** Camera-facing quad matrix (quad spans x ∈ [−.5, .5], y ∈ [0, 1]) centred on `p`. */
export function billboard(eye: Vec3, p: Vec3, s: number): Mat4 {
  const f = norm([eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]]);
  const r = norm(cross([0, 1, 0], f));
  const u = cross(f, r);
  return [
    r[0] * s, r[1] * s, r[2] * s, 0,
    u[0] * s, u[1] * s, u[2] * s, 0,
    f[0], f[1], f[2], 0,
    p[0] - u[0] * s * 0.5, p[1] - u[1] * s * 0.5, p[2] - u[2] * s * 0.5, 1,
  ];
}

/** 3×3 rotation (column-major) → 4×4. */
export const fromMat3 = (r: number[]): Mat4 => [r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1];
