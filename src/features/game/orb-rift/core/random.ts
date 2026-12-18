/** A source of uniform numbers in [0, 1). Every generator takes one so runs can be seeded. */
export type Rand = () => number;

export const uniform = (a: number, b: number, rand: Rand = Math.random) => a + rand() * (b - a);

/** Deterministic xorshift32, for reproducible mazes in tests. */
export function xorshift(seed: number): Rand {
  let s = seed >>> 0 || 0x9e3779b9;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Standard normal sample (Box–Muller). */
export function gauss(rand: Rand) {
  let u = 0;
  while (!u) u = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** Index drawn with probability proportional to `weights`. */
export function weightedIndex(weights: readonly number[], rand: Rand = Math.random) {
  const total = weights.reduce((a, w) => a + w, 0);
  let r = rand() * total;
  for (let i = 0; i < weights.length - 1; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}
