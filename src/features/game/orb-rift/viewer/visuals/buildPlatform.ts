/**
 * Static platform geometry for one maze: floor (with sunken broken tiles), outer gilded
 * walls, posts, and inner walls in three styles (iron fence, gilded stone, rune barrier),
 * contact shadows, the slab underneath, pits and hanging rubble.
 */
import { Group, Mesh, type BufferGeometry, type Material, type ShaderMaterial } from "three";
import { CURB_H, FENCE_H, OUTER_H, POST_H, WALL_T } from "../../core/layout";
import type { RGB } from "../../core/levels";
import type { Vec3 } from "../../core/mat4";
import { isWall, wallStyles } from "../../core/maze/grid";
import type { GameSession } from "../../core/session/GameSession";
import { box, quad, toGeometry, type VertexArray } from "../three/geometry";
import { crackFlowMaterial, phong } from "../three/materials";
import type { TextureBank, TextureKey } from "../three/textures";

const FLOOR_UV = 1 / 2.6;
const SLAB_DEPTH = 1.1;
const SLAB_INSET = 0.7;
const PIT_DEPTH = -1.05;
const AO_WIDTH = 0.34;
const GLOW_WIDTH = 0.55;

export type PlatformBuild = {
  /** Static meshes in platform coordinates (child of the tilting group). */
  group: Group;
  /** Opaque meshes, re-materialled by the debug shading modes. */
  lit: Mesh[];
  /** Contact shadows, rune barrier panels and their floor glow, drawn by the effects pass. */
  ao: BufferGeometry;
  barrier: BufferGeometry;
  barrierGlow: BufferGeometry;
  /** Two additive layers of flowing crack light over the floor. */
  crackFlow: Mesh<BufferGeometry, ShaderMaterial>[];
  triangles: number;
  vertices: number;
  dispose(): void;
};

type Arrays = Record<"floor" | "under" | "curb" | "iron" | "post" | "outer" | "gold" | "cap" | "slab" | "ao" | "bar" | "glow" | "pitWall" | "pitBottom", VertexArray>;

export function buildPlatform(session: GameSession, textures: TextureBank, extraVertices: number): PlatformBuild {
  const { g, W, layout, exit, theme, jumps } = session, X0 = layout.X0, L = layout.size;
  const A: Arrays = { floor: [], under: [], curb: [], iron: [], post: [], outer: [], gold: [], cap: [], slab: [], ao: [], bar: [], glow: [], pitWall: [], pitBottom: [] };
  const styles = wallStyles(g, W, Math.random);
  const edge = (x: number, z: number) => x === 0 || z === 0 || x === W - 1 || z === W - 1;

  // Underside seen through the floor gaps, and pits.
  for (let z = 0; z < W; z++)
    for (let x = 0; x < W; x++) {
      if (jumps.pitSet.has(z * W + x)) continue;
      const a = X0[x], b = X0[x + 1], c = X0[z], d = X0[z + 1];
      quad(A.under, [[a, -0.1, c], [a, -0.1, d], [b, -0.1, d], [b, -0.1, c]], [0, 1, 0], [[a, c], [a, d], [b, d], [b, c]]);
    }
  for (const p of jumps.pits) {
    const a = X0[p.x], b = X0[p.x + 1], c = X0[p.z], d = X0[p.z + 1], y = PIT_DEPTH;
    quad(A.pitWall, [[a, 0, c], [a, y, c], [a, y, d], [a, 0, d]], [1, 0, 0], [[c, 0], [c, 1], [d, 1], [d, 0]]);
    quad(A.pitWall, [[b, 0, d], [b, y, d], [b, y, c], [b, 0, c]], [-1, 0, 0], [[d, 0], [d, 1], [c, 1], [c, 0]]);
    quad(A.pitWall, [[b, 0, c], [b, y, c], [a, y, c], [a, 0, c]], [0, 0, 1], [[b, 0], [b, 1], [a, 1], [a, 0]]);
    quad(A.pitWall, [[a, 0, d], [a, y, d], [b, y, d], [b, 0, d]], [0, 0, -1], [[a, 0], [a, 1], [b, 1], [b, 0]]);
    quad(A.pitBottom, [[a, y, c], [a, y, d], [b, y, d], [b, y, c]], [0, 1, 0], [[0, 0], [0, 1], [1, 1], [1, 0]]);
  }

  // Floor: some tiles sink and tilt in broken worlds (visual only, physics stays flat).
  for (let z = 0; z < W; z++)
    for (let x = 0; x < W; x++) {
      if (g[z][x] || jumps.pitSet.has(z * W + x)) continue;
      const a = X0[x], b = X0[x + 1], c = X0[z], d = X0[z + 1];
      let y = [0, 0, 0, 0];
      const keep = (x === 1 && z === 1) || (x === exit[0] && z === exit[1]);
      if (!keep && Math.random() < theme.dmg * 0.42) {
        const base = -(0.015 + Math.random() * 0.05);
        y = y.map(() => base + (Math.random() - 0.5) * 0.035);
      }
      quad(A.floor, [[a, y[0], c], [a, y[1], d], [b, y[2], d], [b, y[3], c]], [0, 1, 0], [
        [a * FLOOR_UV, c * FLOOR_UV],
        [a * FLOOR_UV, d * FLOOR_UV],
        [b * FLOOR_UV, d * FLOOR_UV],
        [b * FLOOR_UV, c * FLOOR_UV],
      ]);
    }

  // Walls.
  for (let z = 0; z < W; z++)
    for (let x = 0; x < W; x++) {
      if (!g[z][x]) continue;
      const a = X0[x], b = X0[x + 1], c = X0[z], d = X0[z + 1];
      if (edge(x, z)) {
        const corner = (x === 0 || x === W - 1) && (z === 0 || z === W - 1);
        let hh = OUTER_H;
        if (!corner && Math.random() < Math.max(0, theme.dmg - 0.25) * 0.75) hh = OUTER_H * (0.32 + Math.random() * 0.45);
        box(A.outer, a, 0, c, b, hh, d, 0.8);
        box(A.cap, a - 0.025, hh, c - 0.025, b + 0.025, hh + 0.05, d + 0.025, 1);
        if (hh === OUTER_H) box(A.gold, a - 0.008, OUTER_H - 0.16, c - 0.008, b + 0.008, OUTER_H - 0.13, d + 0.008, 1);
      } else if (x % 2 === 0 && z % 2 === 0) {
        box(A.post, a + 0.02, 0, c + 0.02, b - 0.02, POST_H, d - 0.02, 1);
        box(A.cap, a - 0.005, POST_H, c - 0.005, b + 0.005, POST_H + 0.04, d + 0.005, 1);
        box(A.gold, a + 0.012, POST_H - 0.12, c + 0.012, b - 0.012, POST_H - 0.1, d - 0.012, 1);
      } else innerWall(A, x, z, a, b, c, d, Math.max(0, styles[z * W + x]));
      contactShadow(A.ao, g, W, x, z, a, b, c, d);
    }

  // Slab under the platform, tapering inward, with rubble hanging off broken worlds.
  const s: [number, number][] = [[0, 0], [L, 0], [L, L], [0, L]];
  const q: [number, number][] = [[SLAB_INSET, SLAB_INSET], [L - SLAB_INSET, SLAB_INSET], [L - SLAB_INSET, L - SLAB_INSET], [SLAB_INSET, L - SLAB_INSET]];
  for (let i = 0; i < 4; i++) {
    const P = s[i], Q = s[(i + 1) % 4], Qi = q[(i + 1) % 4], Pi = q[i], nx = Q[1] - P[1], nz = P[0] - Q[0], nl = Math.hypot(nx, nz);
    quad(A.slab, [[P[0], 0, P[1]], [Pi[0], -SLAB_DEPTH, Pi[1]], [Qi[0], -SLAB_DEPTH, Qi[1]], [Q[0], 0, Q[1]]], [nx / nl, -0.25, nz / nl], [
      [0, 0],
      [0, SLAB_DEPTH],
      [L * 0.8, SLAB_DEPTH],
      [L * 0.8, 0],
    ]);
  }
  const k = SLAB_INSET;
  quad(A.slab, [[k, -SLAB_DEPTH, k], [L - k, -SLAB_DEPTH, k], [L - k, -SLAB_DEPTH, L - k], [k, -SLAB_DEPTH, L - k]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  for (let i = 0; i < Math.round(theme.dmg * 40); i++) {
    const side = (Math.random() * 4) | 0, u = k + Math.random() * (L - 2 * k);
    const px = side === 0 ? u : side === 1 ? L - k - 0.2 : side === 2 ? u : k + 0.2;
    const pz = side === 0 ? k + 0.2 : side === 1 ? u : side === 2 ? L - k - 0.2 : u;
    const sz = 0.25 + Math.random() * 0.6, hh = 0.3 + Math.random() * 1.4;
    box(A.slab, px - sz / 2, -SLAB_DEPTH - hh, pz - sz / 2, px + sz / 2, -SLAB_DEPTH + 0.05, pz + sz / 2, 0.8);
  }

  // Meshes.
  const group = new Group(), lit: Mesh[] = [];
  const { floor: floorTex, glow: crackMask } = textures.floor(theme);
  const mesh = (arr: VertexArray, map: TextureKey | "floor", o: { tint?: RGB; emit?: RGB; spec?: number; rim?: number; cast?: boolean }) => {
    const tint = o.tint ?? (map === "gold" || map === "floor" ? [1, 1, 1] : theme.tint);
    const m = new Mesh(toGeometry(arr), phong({ map: map === "floor" ? floorTex : textures.get(map), tint, emit: o.emit, spec: o.spec ?? 0.3, rim: o.rim }));
    m.castShadow = Boolean(o.cast);
    m.receiveShadow = true;
    group.add(m);
    lit.push(m);
    return m;
  };
  mesh(A.under, "stone", { spec: 0, tint: [0.25, 0.22, 0.28] });
  const floor = mesh(A.floor, "floor", { spec: 0.6, emit: theme.rune.map((v) => v * 0.12 * theme.glow) as RGB });
  mesh(A.curb, "stone", { spec: 0.2, cast: true });
  mesh(A.iron, "iron", { spec: 0.9, rim: 0.3, cast: true });
  mesh(A.post, "stone", { spec: 0.2, cast: true });
  mesh(A.outer, "stone", { spec: 0.2, cast: true });
  mesh(A.gold, "gold", { spec: 1.4, rim: 0.2, cast: true, emit: [0.1, 0.06, 0.01] });
  mesh(A.cap, "capD", { spec: 0.4, cast: true });
  mesh(A.slab, "stone", { spec: 0.1 });
  mesh(A.pitWall, "stone", { spec: 0.1, tint: [0.16, 0.13, 0.18] });
  mesh(A.pitBottom, "stone", { spec: 0, tint: [0.02, 0.015, 0.03] });

  const crackFlow = [0, 1].map(() => {
    const m = new Mesh(floor.geometry, crackFlowMaterial(crackMask));
    m.frustumCulled = false;
    m.visible = theme.glow > 0;
    group.add(m);
    return m;
  });

  const ao = toGeometry(A.ao), barrier = toGeometry(A.bar), barrierGlow = toGeometry(A.glow);
  const vertices = lit.reduce((n, m) => n + m.geometry.attributes.position.count, 0) + barrier.attributes.position.count + extraVertices;

  return {
    group,
    lit,
    ao,
    barrier,
    barrierGlow,
    crackFlow,
    triangles: Math.floor(vertices / 3),
    vertices,
    dispose() {
      for (const m of lit) {
        m.geometry.dispose();
        (m.material as Material).dispose();
      }
      for (const m of crackFlow) m.material.dispose();
      ao.dispose();
      barrier.dispose();
      barrierGlow.dispose();
    },
  };
}

/** One inner wall segment between two posts, in its wall's style. */
function innerWall(A: Arrays, x: number, z: number, a: number, b: number, c: number, d: number, style: number) {
  const alongX = x % 2 === 1, L = alongX ? b - a : d - c, mid = alongX ? (c + d) / 2 : (a + b) / 2, s0 = alongX ? a : c;
  const seg = (arr: VertexArray, lo: number, hi: number, y0: number, y1: number) =>
    alongX ? box(arr, a, y0, mid - lo, b, y1, mid + hi, 2) : box(arr, mid - lo, y0, c, mid + hi, y1, d, 2);
  if (style === 0) {
    box(A.curb, a, 0, c, b, CURB_H, d, 1);
    const bw = 0.016;
    for (let k = 0; k < 7; k++) {
      const u = s0 + ((k + 0.5) * L) / 7;
      if (alongX) box(A.iron, u - bw, CURB_H, mid - bw, u + bw, FENCE_H, mid + bw, 2);
      else box(A.iron, mid - bw, CURB_H, u - bw, mid + bw, FENCE_H, u + bw, 2);
    }
    seg(A.iron, 0.022, 0.022, FENCE_H - 0.01, FENCE_H + 0.025);
    seg(A.iron, 0.012, 0.012, CURB_H + 0.08, CURB_H + 0.1);
  } else if (style === 1) {
    const hw = WALL_T / 2 - 0.02;
    seg(A.post, hw, hw, 0, FENCE_H - 0.03);
    seg(A.cap, hw + 0.01, hw + 0.01, FENCE_H - 0.03, FENCE_H + 0.01);
    seg(A.gold, hw + 0.004, hw + 0.004, FENCE_H - 0.13, FENCE_H - 0.11);
  } else {
    box(A.curb, a, 0, c, b, CURB_H, d, 1);
    seg(A.gold, 0.03, 0.03, FENCE_H, FENCE_H + 0.025);
    const y0 = CURB_H, y1 = FENCE_H, uv: [number, number][] = [[0, 0], [L, 0], [L, 1], [0, 1]];
    if (alongX) quad(A.bar, [[a, y0, mid], [b, y0, mid], [b, y1, mid], [a, y1, mid]], [0, 0, 1], uv.map(([u, v]) => [u + a, v]));
    else quad(A.bar, [[mid, y0, c], [mid, y0, d], [mid, y1, d], [mid, y1, c]], [1, 0, 0], uv.map(([u, v]) => [u + c, v]));
    const G = GLOW_WIDTH, yy = 0.006, U: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
    const glow = (p: Vec3[]) => quad(A.glow, p, [0, 1, 0], U);
    if (alongX) {
      glow([[a, yy, d], [b, yy, d], [b, yy, d + G], [a, yy, d + G]]);
      glow([[b, yy, c], [a, yy, c], [a, yy, c - G], [b, yy, c - G]]);
    } else {
      glow([[b, yy, d], [b, yy, c], [b + G, yy, c], [b + G, yy, d]]);
      glow([[a, yy, c], [a, yy, d], [a - G, yy, d], [a - G, yy, c]]);
    }
  }
}

/** Soft dark strips on the floor along every wall side that faces an open cell. */
function contactShadow(ao: VertexArray, g: GameSession["g"], W: number, x: number, z: number, a: number, b: number, c: number, d: number) {
  const S = AO_WIDTH, y = 0.004, U: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
  if (!isWall(g, W, x - 1, z)) quad(ao, [[a, y, c], [a, y, d], [a - S, y, d], [a - S, y, c]], [0, 1, 0], U);
  if (!isWall(g, W, x + 1, z)) quad(ao, [[b, y, d], [b, y, c], [b + S, y, c], [b + S, y, d]], [0, 1, 0], U);
  if (!isWall(g, W, x, z - 1)) quad(ao, [[b, y, c], [a, y, c], [a, y, c - S], [b, y, c - S]], [0, 1, 0], U);
  if (!isWall(g, W, x, z + 1)) quad(ao, [[a, y, d], [b, y, d], [b, y, d + S], [a, y, d + S]], [0, 1, 0], U);
}
