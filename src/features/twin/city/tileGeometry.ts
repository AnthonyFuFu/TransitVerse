import { ShapeUtils, Vector2 } from "three";

/**
 * Decode one building tile (see scripts/twin/build-taipei-city.mjs for the
 * format) into compact, indexed vertex arrays: Float32 positions in metres
 * relative to the tile corner, Int8 normals and Uint8 colours (both
 * normalised). Runs in a worker; pure, so it can be tested in Node.
 */
export type TileArrays = {
  position: Float32Array;
  normal: Int8Array;
  color: Uint8Array;
  index: Uint16Array | Uint32Array;
  buildings: number;
};

const LOW = [0x28, 0x32, 0x5a];
const HIGH = [0xb4, 0xc0, 0xde];
const WALL = 0.82;

export function tileArrays(buffer: ArrayBuffer): TileArrays {
  const view = new DataView(buffer);
  const count = view.getUint32(0, true);

  // First pass: sizes.
  let verts = 0;
  let indices = 0;
  for (let o = 4, b = 0; b < count; b++) {
    const n = view.getUint16(o, true);
    verts += n * 4 + n; // wall quads + roof ring
    indices += n * 6 + (n - 2) * 3;
    o += 4 + n * 4;
  }

  const position = new Float32Array(verts * 3);
  const normal = new Int8Array(verts * 3);
  const color = new Uint8Array(verts * 3);
  const index = verts > 0xffff ? new Uint32Array(indices) : new Uint16Array(indices);
  let v = 0; // vertex cursor
  let k = 0; // index cursor
  const xs: number[] = [];
  const zs: number[] = [];

  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number[], shade: number) => {
    position[v * 3] = x;
    position[v * 3 + 1] = y;
    position[v * 3 + 2] = z;
    normal[v * 3] = nx;
    normal[v * 3 + 1] = ny;
    normal[v * 3 + 2] = nz;
    color[v * 3] = c[0] * shade;
    color[v * 3 + 1] = c[1] * shade;
    color[v * 3 + 2] = c[2] * shade;
    return v++;
  };

  for (let o = 4, b = 0; b < count; b++) {
    const n = view.getUint16(o, true);
    const raw = view.getUint16(o + 2, true);
    const h = (raw & 0x7fff) / 10;
    o += 4;
    xs.length = zs.length = 0;
    for (let i = 0; i < n; i++, o += 4) {
      xs.push(view.getInt16(o, true) / 10);
      zs.push(view.getInt16(o + 2, true) / 10);
    }
    // Lighter with height so the skyline reads at a glance.
    const t = Math.min(1, Math.sqrt(h / 140));
    const c = [0, 1, 2].map((ch) => LOW[ch] + (HIGH[ch] - LOW[ch]) * t);

    // Walls: footprint is counter-clockwise from above, so a → b with up is an outward quad.
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const len = Math.hypot(xs[j] - xs[i], zs[j] - zs[i]) || 1;
      const nx = Math.round((-(zs[j] - zs[i]) / len) * 127);
      const nz = Math.round(((xs[j] - xs[i]) / len) * 127);
      const a0 = put(xs[i], 0, zs[i], nx, 0, nz, c, WALL);
      const b0 = put(xs[j], 0, zs[j], nx, 0, nz, c, WALL);
      const b1 = put(xs[j], h, zs[j], nx, 0, nz, c, WALL);
      const a1 = put(xs[i], h, zs[i], nx, 0, nz, c, WALL);
      index[k++] = a0;
      index[k++] = b0;
      index[k++] = b1;
      index[k++] = a0;
      index[k++] = b1;
      index[k++] = a1;
    }
    // Roof.
    const first = v;
    for (let i = 0; i < n; i++) put(xs[i], h, zs[i], 0, 127, 0, c, 1);
    const contour = xs.map((x, i) => new Vector2(x, zs[i]));
    for (const [a, bb, d] of ShapeUtils.triangulateShape(contour, [])) {
      // Face up: counter-clockwise seen from above (z south → negative cross).
      const cross = (xs[bb] - xs[a]) * (zs[d] - zs[a]) - (zs[bb] - zs[a]) * (xs[d] - xs[a]);
      const [p, q, r] = cross < 0 ? [a, bb, d] : [a, d, bb];
      index[k++] = first + p;
      index[k++] = first + q;
      index[k++] = first + r;
    }
  }

  // Degenerate roofs may triangulate to fewer than n − 2 triangles.
  return { position, normal, color, index: index.subarray(0, k) as Uint16Array | Uint32Array, buildings: count };
}
