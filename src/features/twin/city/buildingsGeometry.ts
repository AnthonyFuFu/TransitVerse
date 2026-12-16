import { BufferGeometry, Color, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";
import type { CityBuilding } from "./types";

const low = new Color("#28325a");
const high = new Color("#b4c0de");
const scratch = new Color();

/**
 * Every building extruded from its footprint and merged into one geometry:
 * one draw call for the whole district. Colour lightens with height so the
 * skyline reads at a glance; flat-shaded walls and roofs.
 */
export function buildingsGeometry(buildings: readonly CityBuilding[]): BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const col: number[] = [];

  for (const b of buildings) {
    const n = b.p.length / 2;
    const xs = Array.from({ length: n }, (_, i) => b.p[2 * i]);
    const zs = Array.from({ length: n }, (_, i) => b.p[2 * i + 1]);
    scratch.copy(low).lerp(high, Math.min(1, Math.sqrt(b.h / 140)));
    const wall = [scratch.r * 0.82, scratch.g * 0.82, scratch.b * 0.82];
    const roof = [scratch.r, scratch.g, scratch.b];

    // Walls: footprint is counter-clockwise from above, so (a → b) with up = outward quad.
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ax, az, bx, bz] = [xs[i], zs[i], xs[j], zs[j]];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      // Outward normal of a CCW (seen from +y) edge, with z pointing south: (−dz, dx).
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      const quad = [
        [ax, 0, az],
        [bx, 0, bz],
        [bx, b.h, bz],
        [ax, 0, az],
        [bx, b.h, bz],
        [ax, b.h, az],
      ];
      for (const v of quad) {
        pos.push(...v);
        nrm.push(nx, 0, nz);
        col.push(...wall);
      }
    }
    // Roof.
    const contour = xs.map((x, i) => new Vector2(x, zs[i]));
    for (const [a, c, d] of ShapeUtils.triangulateShape(contour, [])) {
      // Face up: order so the triangle is counter-clockwise seen from above.
      const cross = (xs[c] - xs[a]) * (zs[d] - zs[a]) - (zs[c] - zs[a]) * (xs[d] - xs[a]);
      for (const k of cross < 0 ? [a, c, d] : [a, d, c]) {
        pos.push(xs[k], b.h, zs[k]);
        nrm.push(0, 1, 0);
        col.push(...roof);
      }
    }
  }

  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nrm, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
