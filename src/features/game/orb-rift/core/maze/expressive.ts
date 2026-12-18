/**
 * Expressive range: generate many mazes per algorithm and histogram two metrics against
 * each other, to compare how much of the design space each generator reaches.
 */
import type { Rand } from "../random";
import { dfsMaze, genPaths, grow, measure, neighbors, randomTheta, treePath, type MetricKey, type Metrics } from "./dcmg";

export const RANGE_BINS = 20;
export const RANGE_AXES: readonly [MetricKey, MetricKey][] = [
  ["straight", "term"],
  ["turn", "tj"],
];

export type RangeHistogram = { x: MetricKey; y: MetricKey; bins: Uint16Array; max: number };
export type RangeSet = { name: string; histograms: RangeHistogram[]; coverage: number };

function histogram(ms: Metrics[], x: MetricKey, y: MetricKey): RangeHistogram {
  const B = RANGE_BINS, bins = new Uint16Array(B * B);
  let max = 0;
  for (const m of ms) {
    const i = Math.min(B - 1, (m[x] * B) | 0), j = Math.min(B - 1, (m[y] * B) | 0);
    max = Math.max(max, ++bins[j * B + i]);
  }
  return { x, y, bins, max };
}

export function expressiveRange(size: number, count: number, rand: Rand = Math.random): RangeSet[] {
  const C = size, R = size, nb = neighbors(C, R), region = new Int8Array(C * R);
  const dfs: Metrics[] = [], dc: Metrics[] = [];
  for (let i = 0; i < count; i++) {
    const m = dfsMaze(C, R, rand);
    dfs.push(measure(m, C, R, treePath(m, C, R, 0, C * R - 1)));
  }
  for (let i = 0; i < count; i++) {
    const P = genPaths(C, R, { targets: {} }, rand, 1)[0].p, m = grow(C, R, nb, P, randomTheta(1, rand), region, rand);
    dc.push(measure(m, C, R, P));
  }
  return [
    ["深度優先回溯", dfs],
    ["設計導向生成器（θ 隨機）", dc],
  ].map(([name, ms]) => {
    const histograms = RANGE_AXES.map(([x, y]) => histogram(ms as Metrics[], x, y));
    return { name: name as string, histograms, coverage: histograms[0].bins.filter((v) => v).length };
  });
}
