/**
 * A track centreline with arc-length lookup: position and heading at any
 * distance along it. Pure math, no three.js.
 */
export type TrackPath = {
  length: number;
  pointAt: (s: number) => { x: number; z: number; heading: number };
};

export function trackPath(flat: readonly number[]): TrackPath {
  const xs: number[] = [];
  const zs: number[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    xs.push(flat[i]);
    zs.push(flat[i + 1]);
  }
  const cum = [0];
  for (let i = 1; i < xs.length; i++) cum.push(cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]));
  const length = cum.at(-1) ?? 0;

  return {
    length,
    pointAt(s) {
      const d = Math.max(0, Math.min(length, s));
      // Binary search for the segment containing d.
      let lo = 0;
      let hi = cum.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= d) lo = mid;
        else hi = mid;
      }
      const seg = cum[hi] - cum[lo] || 1;
      const t = (d - cum[lo]) / seg;
      const dx = xs[hi] - xs[lo];
      const dz = zs[hi] - zs[lo];
      // Heading: angle about +y that turns local +x to face along increasing s.
      return { x: xs[lo] + dx * t, z: zs[lo] + dz * t, heading: Math.atan2(-dz, dx) };
    },
  };
}
