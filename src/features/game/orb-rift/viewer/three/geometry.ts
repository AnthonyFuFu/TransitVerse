/**
 * Geometry built from interleaved vertex arrays [x y z nx ny nz u v] × 3 per triangle.
 * The builders push quads and boxes; `toGeometry` turns the array into a BufferGeometry.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry } from "three";
import { cross, type Vec3 } from "../../core/mat4";

export type VertexArray = number[];
type UV = [number, number];

/** Pushes the quad p0..p3 as two triangles with one normal. */
export function quad(arr: VertexArray, p: Vec3[], n: Vec3, uv: UV[]) {
  for (const i of [0, 1, 2, 0, 2, 3]) arr.push(...p[i], ...n, ...uv[i]);
}

/** Axis-aligned box without its bottom face; UVs in world units × k. */
export function box(arr: VertexArray, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, k = 1) {
  const faces: [Vec3, Vec3, Vec3, Vec3, Vec3, UV[]][] = [
    [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], [[x0, z0], [x0, z1], [x1, z1], [x1, z0]]],
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]],
    [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [[x1, y0], [x0, y0], [x0, y1], [x1, y1]]],
    [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [[z1, y0], [z0, y0], [z0, y1], [z1, y1]]],
    [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]],
  ];
  for (const [a, b, c, d, n, uv] of faces) quad(arr, [a, b, c, d], n, uv.map(([u, v]) => [u * k, v * k] as UV));
}

/**
 * Interleaved array → BufferGeometry. Winding is made counter-clockwise relative to the
 * stored normal, because three decides front/back faces by winding.
 */
export function toGeometry(a: VertexArray) {
  const n = a.length / 8, P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      P[i * 3 + k] = a[i * 8 + k];
      N[i * 3 + k] = a[i * 8 + 3 + k];
    }
    T[i * 2] = a[i * 8 + 6];
    T[i * 2 + 1] = a[i * 8 + 7];
  }
  const v = (k: number): Vec3 => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]];
  for (let t = 0; t < n; t += 3) {
    const A = v(t), B = v(t + 1), C = v(t + 2);
    const c = cross([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [C[0] - A[0], C[1] - A[1], C[2] - A[2]]);
    let d = 0;
    for (let k = 0; k < 3; k++) d += c[0] * N[(t + k) * 3] + c[1] * N[(t + k) * 3 + 1] + c[2] * N[(t + k) * 3 + 2];
    if (d < 0)
      for (const [arr, size] of [[P, 3], [N, 3], [T, 2]] as const)
        for (let k = 0; k < size; k++) {
          const x = arr[(t + 1) * size + k];
          arr[(t + 1) * size + k] = arr[(t + 2) * size + k];
          arr[(t + 2) * size + k] = x;
        }
  }
  const G = new BufferGeometry();
  G.setAttribute("position", new BufferAttribute(P, 3));
  G.setAttribute("normal", new BufferAttribute(N, 3));
  G.setAttribute("uv", new BufferAttribute(T, 2));
  return G;
}

/** Unit geometries shared by every run. */
export function createPrimitives() {
  const sphere: VertexArray = [], S = 32, R = 20;
  const point = (i: number, j: number): Vec3 => {
    const th = (i / S) * 2 * Math.PI, ph = (j / R) * Math.PI;
    return [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
  };
  for (let j = 0; j < R; j++)
    for (let i = 0; i < S; i++) {
      const corners: UV[] = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [ii, jj] = corners[k], p = point(ii, jj);
        sphere.push(...p, ...p, (ii / S) * 2, 1 - jj / R);
      }
    }
  const flat: VertexArray = [], standing: VertexArray = [];
  quad(flat, [[-0.5, 0, -0.5], [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5]], [0, 1, 0], [[0, 0], [0, 1], [1, 1], [1, 0]]);
  quad(standing, [[-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  return {
    /** Unit sphere (radius 1). */
    sphere: toGeometry(sphere),
    /** Floor quad, 1×1 on xz, centred. */
    flat: toGeometry(flat),
    /** Upright quad x ∈ [−.5, .5], y ∈ [0, 1], for billboards. */
    quad: toGeometry(standing),
    cube: new BoxGeometry(1, 1, 1),
  };
}

export type Primitives = ReturnType<typeof createPrimitives>;
