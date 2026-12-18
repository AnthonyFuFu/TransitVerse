/**
 * Jump extension built on top of the perfect maze (pure graph theory, testable alone).
 *
 * The maze is a tree T with entrance s and exit t, D = d(s, t). A jump is a one-way arc
 * u→v (over a wall: weight 1, over a pit: weight 2). d_s / d_t are distances from s and
 * to t; walking edges are never removed.
 * - Shortcut: gain g(u,v) = D − (d_s(u) + w + d_t(v)); K shortcuts share the budget so
 *   the solution stays ≥ ρ·D₀.
 * - Decoy: only g ≤ 0, landing closer to t in straight-line distance; maximise
 *   δ = d_t(v) / ‖v − t‖₁.
 * - Must-jump: a pit on a straight, degree-2 solution cell that is a cut vertex, with
 *   two-way pads on both sides, so everything reachable can still reach t.
 */
import type { Rand } from "../random";
import { D4, type WallGrid } from "./grid";

export type JumpKind = "short" | "decoy" | "must";
export type Arc = { u: number; v: number; d: [number, number]; w: number; kind: JumpKind; gain?: number; delta?: number };
export type PitInfo = { p: number; a: number; b: number; d: [number, number] };
export type JumpConfig = { must: number; short: number; decoy: number; rho: number; gmin: number };
export type JumpCheck = { rho: number; stuck: number; reach: number; mustOK: boolean; decoyNoGain: boolean; ok: boolean };
export type JumpPlan = { arcs: Arc[]; pits: PitInfo[]; D0: number; D: number; check: JumpCheck };

const cellsOf = (W: number) => {
  const a: number[] = [];
  for (let z = 1; z < W; z += 2) for (let x = 1; x < W; x += 2) a.push(z * W + x);
  return a;
};

/** Weighted shortest paths (weights 1 or 2); rev walks arcs backwards → distance to `src`. */
export function dist(g: WallGrid, W: number, src: number, pits: Set<number>, arcs: Arc[], rev: boolean) {
  const n = W * W, d = new Float64Array(n).fill(Infinity), done = new Uint8Array(n), out = new Map<number, [number, number][]>();
  for (const a of arcs) {
    const f = rev ? a.v : a.u, to = rev ? a.u : a.v;
    if (!out.has(f)) out.set(f, []);
    out.get(f)!.push([to, a.w]);
  }
  d[src] = 0;
  const heap = [src];
  while (heap.length) {
    let bi = 0;
    for (let i = 1; i < heap.length; i++) if (d[heap[i]] < d[heap[bi]]) bi = i;
    const c = heap[bi];
    heap[bi] = heap[heap.length - 1];
    heap.pop();
    if (done[c]) continue;
    done[c] = 1;
    const x = c % W, z = (c / W) | 0, nb: [number, number][] = [];
    if (!pits.has(c))
      for (const [dx, dz] of D4)
        if (!g[z + dz][x + dx]) {
          const m = c + 2 * dx + 2 * dz * W;
          if (!pits.has(m)) nb.push([m, 1]);
        }
    for (const e of out.get(c) ?? []) nb.push(e);
    for (const [m, w] of nb)
      if (d[c] + w < d[m]) {
        d[m] = d[c] + w;
        heap.push(m);
      }
  }
  return d;
}

export function route(g: WallGrid, W: number, s: number, t: number, pits: Set<number>, arcs: Arc[]) {
  const ds = dist(g, W, s, pits, arcs, false), dt = dist(g, W, t, pits, arcs, true), D = ds[t], on = new Set<number>();
  for (const c of cellsOf(W)) if (ds[c] + dt[c] === D) on.add(c);
  return { ds, dt, D, on };
}

const man = (W: number, a: number, b: number) => (Math.abs((a % W) - (b % W)) + Math.abs(((a / W) | 0) - ((b / W) | 0))) / 2;

function wallPairs(g: WallGrid, W: number) {
  const P: { u: number; v: number; d: [number, number] }[] = [];
  for (const u of cellsOf(W)) {
    const x = u % W, z = (u / W) | 0;
    for (const [dx, dz] of D4) {
      const vx = x + 2 * dx, vz = z + 2 * dz;
      if (vx < 1 || vz < 1 || vx > W - 2 || vz > W - 2) continue;
      if (g[z + dz][x + dx]) P.push({ u, v: vz * W + vx, d: [dx, dz] });
    }
  }
  return P;
}

export function plan(g: WallGrid, W: number, cfg: JumpConfig, rand: Rand): JumpPlan {
  const s = W + 1, t = (W - 2) * W + (W - 2), pits = new Set<number>(), arcs: Arc[] = [], pitInfo: PitInfo[] = [];
  const used = new Set([s, t]);
  const D0 = route(g, W, s, t, pits, arcs).D, pairs = wallPairs(g, W);

  // 1) Shortcuts: the k-th may shrink the solution to at most D₀(1 − (1 − ρ)k/K).
  for (let k = 0; k < cfg.short; k++) {
    const { ds, dt, D } = route(g, W, s, t, pits, arcs), lim = D0 * (1 - ((1 - cfg.rho) * (k + 1)) / cfg.short);
    let best: (typeof pairs)[number] & { gain: number } | null = null, bs = -1;
    for (const p of pairs) {
      if (used.has(p.u) || used.has(p.v) || !isFinite(ds[p.u])) continue;
      const gain = D - (ds[p.u] + 1 + dt[p.v]);
      if (gain < cfg.gmin || D - gain < lim) continue;
      const sc = gain + rand() * 0.5;
      if (sc > bs) {
        bs = sc;
        best = { ...p, gain };
      }
    }
    if (!best) break;
    arcs.push({ u: best.u, v: best.v, d: best.d, w: 1, kind: "short", gain: best.gain });
    used.add(best.u);
    used.add(best.v);
  }

  // 2) Decoys: never shorter; prefer on-route take-offs first.
  for (let k = 0; k < cfg.decoy; k++) {
    const { ds, dt, D, on } = route(g, W, s, t, pits, arcs);
    let best: (typeof pairs)[number] & { gain: number; delta: number } | null = null, bs = -1;
    for (const strict of [true, false]) {
      for (const p of pairs) {
        if (used.has(p.u) || used.has(p.v) || !isFinite(ds[p.u])) continue;
        if (strict && !on.has(p.u)) continue;
        const gain = D - (ds[p.u] + 1 + dt[p.v]);
        if (gain > 0) continue;
        const eu = man(W, p.u, t), ev = man(W, p.v, t);
        if (ev >= eu) continue;
        const delta = dt[p.v] / Math.max(1, ev), sc = delta + rand() * 0.01;
        if (sc > bs) {
          bs = sc;
          best = { ...p, gain, delta };
        }
      }
      if (best) break;
    }
    if (!best) break;
    arcs.push({ u: best.u, v: best.v, d: best.d, w: 1, kind: "decoy", gain: best.gain, delta: best.delta });
    used.add(best.u);
    used.add(best.v);
  }

  // 3) Must-jumps (pits) last, so the cut-vertex test includes the other arcs.
  for (let k = 0; k < cfg.must; k++) {
    const { ds, D, on } = route(g, W, s, t, pits, arcs), frac = (k + 1) / (cfg.must + 1);
    let best: PitInfo | null = null, bs = -Infinity;
    for (const p of on) {
      if (used.has(p) || pits.has(p)) continue;
      const x = p % W, z = (p / W) | 0, open = D4.map(([dx, dz]) => !g[z + dz][x + dx]);
      let d: [number, number] | null = null;
      if (open[0] && open[1] && !open[2] && !open[3]) d = [1, 0];
      else if (open[2] && open[3] && !open[0] && !open[1]) d = [0, 1];
      if (!d) continue;
      const a = p - 2 * d[0] - 2 * d[1] * W, b = p + 2 * d[0] + 2 * d[1] * W;
      if (used.has(a) || used.has(b) || pits.has(a) || pits.has(b)) continue;
      if (pitInfo.some((q) => man(W, q.p, p) < 3)) continue;
      const np = new Set(pits);
      np.add(p);
      if (isFinite(dist(g, W, s, np, arcs, false)[t])) continue; // not a cut vertex → not a must-jump
      const sc = -Math.abs(ds[p] - frac * D) + rand() * 0.5;
      if (sc > bs) {
        bs = sc;
        best = { p, a, b, d };
      }
    }
    if (!best) break;
    pits.add(best.p);
    pitInfo.push(best);
    used.add(best.p);
    used.add(best.a);
    used.add(best.b);
    arcs.push(
      { u: best.a, v: best.b, d: best.d, w: 2, kind: "must" },
      { u: best.b, v: best.a, d: [-best.d[0], -best.d[1]], w: 2, kind: "must" },
    );
  }

  // Validation: (i) solution lower bound (ii) no dead traps (iii) every pit is required (iv) decoys never help.
  const { ds, dt, D } = route(g, W, s, t, pits, arcs);
  let reach = 0, stuck = 0;
  for (const c of cellsOf(W))
    if (isFinite(ds[c])) {
      reach++;
      if (!isFinite(dt[c])) stuck++;
    }
  const mustOK = pitInfo.every(
    (q) => !isFinite(dist(g, W, s, pits, arcs.filter((a) => !(a.kind === "must" && (a.u === q.a || a.u === q.b))), false)[t]),
  );
  const Dn = route(g, W, s, t, pits, arcs.filter((a) => a.kind !== "decoy")).D;
  return {
    arcs,
    pits: pitInfo,
    D0,
    D,
    check: { rho: D / D0, stuck, reach, mustOK, decoyNoGain: Dn === D, ok: D >= cfg.rho * D0 - 1e-9 && stuck === 0 && mustOK && Dn === D },
  };
}
