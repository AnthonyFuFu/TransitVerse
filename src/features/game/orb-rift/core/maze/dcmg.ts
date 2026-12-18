/**
 * Design-centric maze generation.
 *
 * A maze is a spanning tree on a C×R grid; each cell stores its open sides as 4 bits
 * (1:+x 2:−x 4:+y 8:−y). Pipeline: design targets → solution path (loop-erased random
 * walk + simulated annealing) → grow the rest of the tree around the path with a
 * parametric growing tree → search θ with the cross-entropy method, keep the lowest ADV.
 */
import { gauss, type Rand } from "../random";

const DX = [1, -1, 0, 0];
const DY = [0, 0, 1, -1];
export const BIT = [1, 2, 4, 8];
export const OPP = [1, 0, 3, 2];
const POP = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

/** Cell type by mask: 0 terminal, 1 straight, 2 turn, 3 T-junction, 4 cross (−1 unused). */
export const CELL_TYPE = new Int8Array(16).map((_, m) => {
  const d = POP[m];
  if (d === 0) return -1;
  if (d === 1) return 0;
  if (d === 2) return m === 3 || m === 12 ? 1 : 2;
  return d === 3 ? 3 : 4;
});

export const METRIC_KEYS = ["len", "pturn", "dec", "turn", "straight", "tj", "cross", "term"] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];
/** Keys measured on the solution path; the rest are whole-maze ratios. */
export const PATH_METRIC_COUNT = 3;

export type Targets = Partial<Record<MetricKey, number>>;
export type RegionTargets = { turn: number; straight: number };
export type Region = { name: string; x0: number; y0: number; x1: number; y1: number; t: RegionTargets };
export type DesignSpec = { targets: Targets; regions: Region[] | null; waypoints: number[] };

type TypeRatios = { turn: number; straight: number; tj: number; cross: number; term: number };
export type RegionMetrics = TypeRatios & { counts: number[] };
export type Metrics = TypeRatios & {
  counts: number[];
  L: number;
  turns: number;
  decisions: number;
  len: number;
  pturn: number;
  dec: number;
  regions?: RegionMetrics[];
};

export type Candidate = { m: Uint8Array; path: number[]; met: Metrics; adv: number; theta?: Float64Array };

export function neighbors(C: number, R: number) {
  const nb = new Int32Array(C * R * 4);
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++)
      for (let d = 0; d < 4; d++) {
        const a = x + DX[d], b = y + DY[d];
        nb[(y * C + x) * 4 + d] = a < 0 || b < 0 || a >= C || b >= R ? -1 : b * C + a;
      }
  return nb;
}

/* ---------- Metrics ---------- */

/** Counts normalised by their theoretical maximum (a tree on n cells has 2 + T + 2·Cross leaves). */
function normCounts(cnt: number[], n: number): TypeRatios {
  return {
    turn: cnt[2] / n,
    straight: cnt[1] / n,
    tj: cnt[3] / Math.max(1, (n - 2) / 2),
    cross: cnt[4] / Math.max(1, (n - 2) / 3),
    term: cnt[0] / Math.max(1, (2 * n + 2) / 3),
  };
}

function pathMetrics(m: Uint8Array | null, path: number[], C: number, R: number) {
  const L = path.length - 1, lmin = C + R - 2;
  let lmax = C * R - 1;
  if ((lmax - lmin) % 2) lmax--;
  let turns = 0, decisions = 0;
  for (let i = 1; i < L; i++) {
    const a = path[i - 1], b = path[i + 1];
    if (a % C !== b % C && ((a / C) | 0) !== ((b / C) | 0)) turns++;
    if (POP[m ? m[path[i]] : 0] >= 3) decisions++;
  }
  return {
    L,
    turns,
    decisions,
    len: lmax > lmin ? (L - lmin) / (lmax - lmin) : 0,
    pturn: L > 1 ? turns / (L - 1) : 0,
    dec: L > 1 ? decisions / (L - 1) : 0,
  };
}

export function measure(m: Uint8Array, C: number, R: number, path: number[], regions?: Region[] | null): Metrics {
  const n = C * R, cnt = [0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) cnt[CELL_TYPE[m[i]]]++;
  const out: Metrics = { counts: cnt, ...normCounts(cnt, n), ...pathMetrics(m, path, C, R) };
  if (regions)
    out.regions = regions.map((r) => {
      const c = [0, 0, 0, 0, 0];
      let k = 0;
      for (let y = r.y0; y < r.y1; y++)
        for (let x = r.x0; x < r.x1; x++) {
          c[CELL_TYPE[m[y * C + x]]]++;
          k++;
        }
      return { counts: c, ...normCounts(c, k) };
    });
  return out;
}

/** Average design value: mean absolute difference over the targets the designer set. */
export function adv(met: Metrics, spec: DesignSpec) {
  let s = 0, k = 0;
  for (const key of METRIC_KEYS) {
    const t = spec.targets[key];
    if (t == null) continue;
    s += Math.abs(met[key] - t);
    k++;
  }
  spec.regions?.forEach((r, i) => {
    const rm = met.regions?.[i];
    if (!rm) return;
    for (const key of ["turn", "straight"] as const) {
      s += Math.abs(rm[key] - r.t[key]);
      k++;
    }
  });
  return k ? s / k : 0;
}

/* ---------- Stage 2: solution path ---------- */

/** Loop-erased random walk: the s→t path of a uniform spanning tree (no DFS straight-line bias). */
function lerw(C: number, R: number, nb: Int32Array, s: number, t: number, block: Uint8Array, rand: Rand) {
  const next = new Int32Array(C * R).fill(-1);
  const lim = 400 * C * R;
  let u = s, steps = 0;
  while (u !== t) {
    let v = -1;
    for (let tries = 0; tries < 16 && v < 0; tries++) {
      const w = nb[u * 4 + ((rand() * 4) | 0)];
      if (w >= 0 && !block[w]) v = w;
    }
    if (v < 0) return null;
    next[u] = v;
    u = v;
    if (++steps > lim) return null;
  }
  const p = [s];
  for (u = s; u !== t; ) {
    u = next[u];
    p.push(u);
  }
  return p;
}

function basePath(C: number, R: number, nb: Int32Array, s: number, t: number, way: number[], rand: Rand) {
  const pts = [s, ...way, t];
  for (let attempt = 0; attempt < 30; attempt++) {
    const block = new Uint8Array(C * R);
    let p = [s], ok = true;
    for (let i = 1; i < pts.length && ok; i++) {
      for (let j = i + 1; j < pts.length; j++) block[pts[j]] = 1;
      block[pts[i]] = 0;
      for (const c of p) block[c] = 1;
      block[pts[i - 1]] = 0;
      const seg = lerw(C, R, nb, pts[i - 1], pts[i], block, rand);
      if (!seg) {
        ok = false;
        break;
      }
      p = p.concat(seg.slice(1));
    }
    if (ok) return p;
  }
  return null;
}

function pathCost(p: number[], C: number, R: number, tg: Targets) {
  const pm = pathMetrics(null, p, C, R);
  let s = 0;
  if (tg.len != null) s += Math.abs(pm.len - tg.len);
  if (tg.pturn != null) s += Math.abs(pm.pturn - tg.pturn);
  return s;
}

/** Simulated annealing with three simple-path moves: detour (+2), shortcut (−2), corner flip. */
function refinePath(p: number[], C: number, R: number, tg: Targets, fixed: Set<number>, rand: Rand, iters: number) {
  if (tg.len == null && tg.pturn == null) return p;
  const occ = new Uint8Array(C * R);
  for (const c of p) occ[c] = 1;
  let cost = pathCost(p, C, R, tg);
  const X = (c: number) => c % C, Y = (c: number) => (c / C) | 0;
  const adj = (a: number, b: number) => Math.abs(X(a) - X(b)) + Math.abs(Y(a) - Y(b)) === 1;
  for (let it = 0; it < iters && cost > 1e-4; it++) {
    const T = 0.02 * (1 - it / iters), mv = (rand() * 3) | 0, L = p.length - 1;
    let q: number[] | null = null;
    if (mv === 0) {
      const i = (rand() * L) | 0, a = p[i], b = p[i + 1], h = Y(a) === Y(b), o = rand() < 0.5 ? 1 : -1;
      const ax = X(a) + (h ? 0 : o), ay = Y(a) + (h ? o : 0), bx = X(b) + (h ? 0 : o), by = Y(b) + (h ? o : 0);
      if (ax >= 0 && ay >= 0 && bx >= 0 && by >= 0 && ax < C && bx < C && ay < R && by < R) {
        const a2 = ay * C + ax, b2 = by * C + bx;
        if (!occ[a2] && !occ[b2]) q = [...p.slice(0, i + 1), a2, b2, ...p.slice(i + 1)];
      }
    } else if (mv === 1 && L >= 3) {
      const i = (rand() * (L - 2)) | 0;
      if (adj(p[i], p[i + 3]) && !fixed.has(p[i + 1]) && !fixed.has(p[i + 2])) q = [...p.slice(0, i + 1), ...p.slice(i + 3)];
    } else if (L >= 2) {
      const i = 1 + ((rand() * (L - 1)) | 0), a = p[i - 1], b = p[i + 1];
      if (X(a) !== X(b) && Y(a) !== Y(b) && !fixed.has(p[i])) {
        const c = (Y(a) + Y(b) - Y(p[i])) * C + X(a) + X(b) - X(p[i]);
        if (!occ[c]) {
          q = p.slice();
          q[i] = c;
        }
      }
    }
    if (!q) continue;
    const nc = pathCost(q, C, R, tg);
    if (nc <= cost || rand() < Math.exp((cost - nc) / Math.max(T, 1e-6))) {
      for (const c of p) occ[c] = 0;
      for (const c of q) occ[c] = 1;
      p = q;
      cost = nc;
    }
  }
  return p;
}

export function genPaths(C: number, R: number, spec: Pick<DesignSpec, "targets"> & { waypoints?: number[] }, rand: Rand, k: number) {
  const nb = neighbors(C, R), s = 0, t = C * R - 1, way = spec.waypoints ?? [], fixed = new Set([s, t, ...way]);
  const out: { p: number[]; cost: number }[] = [];
  for (let i = 0; i < k; i++) {
    let p = basePath(C, R, nb, s, t, way, rand);
    if (!p) continue;
    p = refinePath(p, C, R, spec.targets, fixed, rand, 60 * C * R);
    out.push({ p, cost: pathCost(p, C, R, spec.targets) });
  }
  return out.sort((a, b) => a.cost - b.cost);
}

/* ---------- Stage 3: grow the maze around the path ---------- */

/** θ per region: [log w_turn, log w_straight, log w_T, log w_cross, λ, log w_decision]. */
export const THETA_SIZE = 6;

/**
 * Parametric growing tree: each step extends the tree frontier by one edge, weighted by the
 * cell type the edge creates; λ is the chance to keep growing from the newest cell.
 */
export function grow(C: number, R: number, nb: Int32Array, path: number[], theta: Float64Array, regionOf: Int8Array, rand: Rand) {
  const n = C * R, m = new Uint8Array(n), inT = new Uint8Array(n), onP = new Uint8Array(n);
  const nr = theta.length / THETA_SIZE, Wt = new Float64Array(nr * 8);
  for (let r = 0; r < nr; r++) {
    const b = r * THETA_SIZE;
    Wt[r * 8] = Math.exp(theta[b]);
    Wt[r * 8 + 1] = Math.exp(theta[b + 1]);
    Wt[r * 8 + 2] = Math.exp(theta[b + 2]);
    Wt[r * 8 + 3] = Math.exp(theta[b + 3]);
    Wt[r * 8 + 4] = theta[b + 4];
    Wt[r * 8 + 5] = Math.exp(theta[b + 5]);
  }
  const weight = (u: number, mask: number) => {
    const r = regionOf[u] * 8, d = POP[mask];
    const w = d === 2 ? (mask === 3 || mask === 12 ? Wt[r + 1] : Wt[r]) : d === 3 ? Wt[r + 2] : Wt[r + 3];
    return onP[u] ? w * Wt[r + 5] : w;
  };
  for (let i = 0; i < path.length; i++) {
    const u = path[i];
    inT[u] = onP[u] = 1;
    if (i) {
      const a = path[i - 1];
      for (let d = 0; d < 4; d++)
        if (nb[a * 4 + d] === u) {
          m[a] |= BIT[d];
          m[u] |= BIT[OPP[d]];
        }
    }
  }
  const fu = new Int32Array(n * 4), fd = new Uint8Array(n * 4), fw = new Float64Array(n * 4);
  let fl = 0;
  const push = (u: number) => {
    for (let d = 0; d < 4; d++) {
      const v = nb[u * 4 + d];
      if (v >= 0 && !inT[v]) {
        fu[fl] = u;
        fd[fl++] = d;
      }
    }
  };
  for (const u of path) push(u);
  let cnt = path.length, last = -1;
  const lw = [0, 0, 0, 0];
  while (cnt < n) {
    let pu = -1, pd = -1;
    if (last >= 0 && rand() < Wt[regionOf[last] * 8 + 4]) {
      let tot = 0;
      for (let d = 0; d < 4; d++) {
        const v = nb[last * 4 + d];
        lw[d] = v >= 0 && !inT[v] ? weight(last, m[last] | BIT[d]) : 0;
        tot += lw[d];
      }
      if (tot > 0) {
        let x = rand() * tot;
        for (let d = 0; d < 4; d++) {
          x -= lw[d];
          if (x <= 0 && lw[d] > 0) {
            pu = last;
            pd = d;
            break;
          }
        }
      }
    }
    if (pu < 0) {
      let k = 0, tot = 0;
      for (let i = 0; i < fl; i++) {
        const u = fu[i], d = fd[i];
        if (inT[nb[u * 4 + d]]) continue;
        fu[k] = u;
        fd[k] = d;
        tot += weight(u, m[u] | BIT[d]);
        fw[k++] = tot;
      }
      fl = k;
      const x = rand() * tot;
      let lo = 0, hi = fl - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (fw[mid] < x) lo = mid + 1;
        else hi = mid;
      }
      pu = fu[lo];
      pd = fd[lo];
    }
    const v = nb[pu * 4 + pd];
    m[pu] |= BIT[pd];
    m[v] |= BIT[OPP[pd]];
    inT[v] = 1;
    cnt++;
    last = v;
    push(v);
  }
  return m;
}

/* ---------- Search-based PCG: cross-entropy method over θ ---------- */

export type DesignOptions = { rand?: Rand; budget?: number; rounds?: number; pathCands?: number };
export type DesignResult = { best: Candidate; top: Candidate[]; evals: number; ms: number; pathCost: number };

export function design(C: number, R: number, spec: DesignSpec, opt: DesignOptions = {}): DesignResult {
  const t0 = performance.now();
  const rand = opt.rand ?? Math.random, budget = opt.budget ?? 600, rounds = opt.rounds ?? 5, nb = neighbors(C, R);
  const paths = genPaths(C, R, spec, rand, opt.pathCands ?? 12);
  if (!paths.length) throw new Error("無法產生解答路徑");
  const top = paths.slice(0, 3), regions = spec.regions, nr = regions ? regions.length : 1;
  const regionOf = new Int8Array(C * R);
  regions?.forEach((r, i) => {
    for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) regionOf[y * C + x] = i;
  });
  const D = nr * THETA_SIZE, mu = new Float64Array(D), sd = new Float64Array(D).fill(1.6);
  for (let r = 0; r < nr; r++) {
    mu[r * THETA_SIZE + 4] = 0.5;
    sd[r * THETA_SIZE + 4] = 0.35;
  }
  const best: Candidate[] = [];
  const pop = Math.ceil(budget / rounds);
  let evals = 0;
  for (let rd = 0; rd < rounds; rd++) {
    const batch: (Candidate & { theta: Float64Array })[] = [];
    for (let k = 0; k < pop && evals < budget; k++, evals++) {
      const th = new Float64Array(D);
      for (let j = 0; j < D; j++) {
        th[j] = mu[j] + sd[j] * gauss(rand);
        th[j] = j % THETA_SIZE === 4 ? Math.min(1, Math.max(0, th[j])) : Math.max(-6, Math.min(6, th[j]));
      }
      const P = top[k % top.length].p, m = grow(C, R, nb, P, th, regionOf, rand), met = measure(m, C, R, P, regions);
      const c = { m, path: P, met, adv: adv(met, spec), theta: th };
      batch.push(c);
      if (best.length < 10 || c.adv < best[best.length - 1].adv) {
        best.push(c);
        best.sort((a, b) => a.adv - b.adv);
        if (best.length > 10) best.pop();
      }
    }
    batch.sort((a, b) => a.adv - b.adv);
    const elite = batch.slice(0, Math.max(3, Math.ceil(batch.length * 0.2)));
    for (let j = 0; j < D; j++) {
      let s = 0;
      for (const c of elite) s += c.theta[j];
      const mean = s / elite.length;
      let v = 0;
      for (const c of elite) v += (c.theta[j] - mean) ** 2;
      mu[j] = 0.3 * mu[j] + 0.7 * mean;
      sd[j] = Math.max(j % THETA_SIZE === 4 ? 0.05 : 0.2, 0.3 * sd[j] + 0.7 * Math.sqrt(v / elite.length));
    }
  }
  return { best: best[0], top: best, evals, ms: performance.now() - t0, pathCost: top[0].cost };
}

/* ---------- Dead-end trees: forward / backward / alcove ---------- */

export type DeadEndClass = -1 | 0 | 1 | 2 | 3; // −1 none, 0 on path, 1 forward, 2 backward, 3 alcove
export type DeadEnds = { forward: number; backward: number; alcove: number; sizes: number[]; cls: Int8Array };

export function deadEnds(m: Uint8Array, C: number, R: number, path: number[]): DeadEnds {
  const onP = new Int32Array(C * R).fill(-1);
  path.forEach((c, i) => (onP[c] = i));
  const nb = neighbors(C, R), t = C * R - 1;
  const md = (c: number) => Math.abs((c % C) - (t % C)) + Math.abs(((c / C) | 0) - ((t / C) | 0));
  const res: DeadEnds = { forward: 0, backward: 0, alcove: 0, sizes: [], cls: new Int8Array(C * R).fill(-1) };
  path.forEach((c) => (res.cls[c] = 0));
  for (const u of path)
    for (let d = 0; d < 4; d++) {
      if (!(m[u] & BIT[d])) continue;
      const v = nb[u * 4 + d];
      if (onP[v] >= 0) continue;
      let size = 0, line = true;
      const st: [number, number][] = [[v, u]], cells: number[] = [];
      while (st.length) {
        const [a, from] = st.pop()!;
        size++;
        cells.push(a);
        if (m[a] !== BIT[OPP[d]] && m[a] !== (BIT[d] | BIT[OPP[d]])) line = false;
        for (let e = 0; e < 4; e++) {
          if (!(m[a] & BIT[e])) continue;
          const b = nb[a * 4 + e];
          if (b !== from) st.push([b, a]);
        }
      }
      res.sizes.push(size);
      const k = line ? 3 : md(v) < md(u) ? 1 : 2;
      if (k === 3) res.alcove++;
      else if (k === 1) res.forward++;
      else res.backward++;
      for (const c of cells) res.cls[c] = k;
    }
  return res;
}

/* ---------- Baseline and output ---------- */

/** Recursive-backtracker maze, the comparison baseline. */
export function dfsMaze(C: number, R: number, rand: Rand) {
  const n = C * R, nb = neighbors(C, R), m = new Uint8Array(n), vis = new Uint8Array(n), st = [0];
  vis[0] = 1;
  while (st.length) {
    const u = st[st.length - 1], o: number[] = [];
    for (let d = 0; d < 4; d++) {
      const v = nb[u * 4 + d];
      if (v >= 0 && !vis[v]) o.push(d);
    }
    if (!o.length) {
      st.pop();
      continue;
    }
    const d = o[(rand() * o.length) | 0], v = nb[u * 4 + d];
    m[u] |= BIT[d];
    m[v] |= BIT[OPP[d]];
    vis[v] = 1;
    st.push(v);
  }
  return m;
}

/** The unique s→t path in a tree. */
export function treePath(m: Uint8Array, C: number, R: number, s: number, t: number) {
  const nb = neighbors(C, R), par = new Int32Array(C * R).fill(-1), q = [s];
  par[s] = s;
  for (let i = 0; i < q.length; i++) {
    const u = q[i];
    for (let d = 0; d < 4; d++)
      if (m[u] & BIT[d]) {
        const v = nb[u * 4 + d];
        if (par[v] < 0) {
          par[v] = u;
          q.push(v);
        }
      }
  }
  const p = [t];
  while (p[0] !== s) p.unshift(par[p[0]]);
  return p;
}

export function randomTheta(nr: number, rand: Rand) {
  const th = new Float64Array(nr * THETA_SIZE);
  for (let j = 0; j < th.length; j++) th[j] = j % THETA_SIZE === 4 ? rand() : (rand() * 2 - 1) * 4;
  return th;
}
