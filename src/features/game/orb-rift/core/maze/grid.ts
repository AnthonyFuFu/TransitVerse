/**
 * Wall grid used by the game: a (2R+1)×(2C+1) array where 1 is wall. Odd/odd entries are
 * cells, odd/even entries the walls between them, even/even the posts.
 */
import type { Rand } from "../random";

export type WallGrid = Uint8Array[];

export const D4: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Spanning tree (cell masks) → wall grid. */
export function toGrid(m: Uint8Array, C: number, R: number): WallGrid {
  const g = Array.from({ length: 2 * R + 1 }, () => new Uint8Array(2 * C + 1).fill(1));
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const k = m[y * C + x];
      g[2 * y + 1][2 * x + 1] = 0;
      if (k & 1) g[2 * y + 1][2 * x + 2] = 0;
      if (k & 4) g[2 * y + 2][2 * x + 1] = 0;
    }
  return g;
}

export const isWall = (g: WallGrid, W: number, x: number, z: number) =>
  x < 0 || z < 0 || x >= W || z >= W || g[z][x] === 1;

/** Open neighbours of a grid entry. */
export const openDegree = (g: WallGrid, x: number, z: number) => D4.filter(([dx, dz]) => !g[z + dz][x + dx]).length;

/** Breadth-first distances over open grid entries. */
export function bfs(g: WallGrid, W: number, sx: number, sz: number) {
  const d = new Int32Array(W * W).fill(-1), q = [sz * W + sx];
  d[q[0]] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i], x = c % W, z = (c / W) | 0;
    for (const [dx, dz] of D4) {
      const a = x + dx, b = z + dz;
      if (isWall(g, W, a, b)) continue;
      const k = b * W + a;
      if (d[k] < 0) {
        d[k] = d[c] + 1;
        q.push(k);
      }
    }
  }
  return d;
}

/**
 * Output post-processing: opens `k` walls, each time the sampled wall whose two sides are
 * furthest apart along the current paths, so every loop is a meaningful shortcut.
 * Mutates `g`; returns the opened entries.
 */
export function addLoops(g: WallGrid, W: number, k: number, rand: Rand) {
  const loops: [number, number][] = [];
  for (let i = 0; i < k; i++) {
    const d = bfs(g, W, 1, 1);
    let best: [number, number] | null = null, bv = -1;
    for (let t = 0; t < 80; t++) {
      const z = 1 + ((rand() * (W - 2)) | 0), x = 1 + ((rand() * (W - 2)) | 0);
      if (!g[z][x] || (x + z) % 2 === 0) continue;
      const [a, b] = x % 2 ? [(z - 1) * W + x, (z + 1) * W + x] : [z * W + x - 1, z * W + x + 1];
      const v = Math.abs(d[a] - d[b]);
      if (v > bv) {
        bv = v;
        best = [x, z];
      }
    }
    if (best) {
      g[best[1]][best[0]] = 0;
      loops.push(best);
    }
  }
  return loops;
}

/** Wall look: 0 iron fence, 1 gilded stone, 2 flowing rune barrier. */
export type WallStyle = 0 | 1 | 2;

/** Collinear connected wall segments form one wall; each wall gets one random style. */
export function wallStyles(g: WallGrid, W: number, rand: Rand) {
  const st = new Int8Array(W * W).fill(-1);
  const pick = (): WallStyle => {
    const r = rand();
    return r < 0.4 ? 0 : r < 0.75 ? 1 : 2;
  };
  for (let z = 2; z < W - 1; z += 2) {
    let x = 1;
    while (x < W - 1) {
      if (!g[z][x]) {
        x += 2;
        continue;
      }
      const t = pick();
      while (x < W - 1 && g[z][x]) {
        st[z * W + x] = t;
        x += 2;
      }
    }
  }
  for (let x = 2; x < W - 1; x += 2) {
    let z = 1;
    while (z < W - 1) {
      if (!g[z][x]) {
        z += 2;
        continue;
      }
      const t = pick();
      while (z < W - 1 && g[z][x]) {
        st[z * W + x] = t;
        z += 2;
      }
    }
  }
  return st;
}
