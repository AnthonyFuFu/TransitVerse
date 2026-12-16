import { BufferAttribute, BufferGeometry, Mesh, type Group, type Material } from "three";
import type { TileArrays } from "./tileGeometry";
import { tileUrl, type CityIndex } from "./types";

/*
 * Streams building tiles around the camera target. Tiles inside the load
 * radius are fetched and triangulated in workers (nearest first, a few at a
 * time); tiles beyond the radius plus a margin are removed and their GPU
 * buffers freed, so memory follows what is on screen. Zoomed far out, no
 * buildings are kept at all: the districts carry the view.
 */

export type StreamStats = { tiles: number; buildings: number; loading: number; triangles: number };

/** Camera distances: buildings only below HIDE_ABOVE; the radius grows with distance. */
export const HIDE_ABOVE = 9000;
const MIN_RADIUS = 900;
const MAX_RADIUS = 3200;
/** Extra distance before a loaded tile is dropped, so tiles don't thrash at the edge. */
const KEEP_MARGIN = 700;
const MAX_IN_FLIGHT = 6;
const WORKERS = 2;
const RISE_MS = 450;

type Tile = {
  key: string;
  i: number;
  j: number;
  cx: number;
  cz: number;
  buildings: number;
  state: "idle" | "loading" | "ready";
  request?: number;
  mesh?: Mesh;
  born?: number;
  triangles?: number;
};

export const loadRadius = (distance: number) => Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, distance * 1.1));

export class TileStreamer {
  private tiles: Tile[];
  private byRequest = new Map<number, Tile>();
  private workers: Worker[] = [];
  private nextRequest = 1;
  private lastStats = "";
  private size: number;

  constructor(
    index: CityIndex,
    private group: Group,
    private material: Material,
    private onStats: (s: StreamStats) => void,
    createWorker: () => Worker,
  ) {
    const size = (this.size = index.tileSize);
    this.tiles = index.tiles.map(([i, j, buildings]) => ({
      key: `${i}_${j}`,
      i,
      j,
      cx: (i + 0.5) * size,
      cz: (j + 0.5) * size,
      buildings,
      state: "idle",
    }));
    for (let w = 0; w < WORKERS; w++) {
      const worker = createWorker();
      worker.onmessage = (e) => this.receive(e.data);
      this.workers.push(worker);
    }
  }

  /** Decide what to load and what to drop for a camera looking at (x, z) from `distance`. */
  update(x: number, z: number, distance: number) {
    const show = distance < HIDE_ABOVE;
    const radius = loadRadius(distance);
    const near = (t: Tile) => Math.hypot(t.cx - x, t.cz - z);

    for (const t of this.tiles) {
      if (t.state === "idle") continue;
      if (!show || near(t) > radius + KEEP_MARGIN) this.drop(t);
    }
    if (!show) return this.report();

    let inFlight = this.byRequest.size;
    const wanted = this.tiles
      .filter((t) => t.state === "idle" && near(t) <= radius)
      .sort((a, b) => near(a) - near(b));
    for (const t of wanted) {
      if (inFlight >= MAX_IN_FLIGHT) break;
      this.request(t);
      inFlight++;
    }
    this.report();
  }

  /** Per-frame: newly arrived tiles rise out of the ground. */
  animate(now: number) {
    for (const t of this.tiles) {
      if (t.state !== "ready" || t.born === undefined || !t.mesh) continue;
      const k = Math.min(1, (now - t.born) / RISE_MS);
      t.mesh.scale.y = Math.max(0.001, 1 - (1 - k) ** 3);
      if (k >= 1) t.born = undefined;
    }
  }

  dispose() {
    for (const t of this.tiles) this.drop(t);
    for (const w of this.workers) w.terminate();
    this.workers = [];
  }

  private request(t: Tile) {
    const id = this.nextRequest++;
    t.state = "loading";
    t.request = id;
    this.byRequest.set(id, t);
    this.workers[id % this.workers.length].postMessage({ id, url: tileUrl(t.i, t.j) });
  }

  private receive(msg: { id: number; arrays?: TileArrays; error?: string }) {
    const t = this.byRequest.get(msg.id);
    this.byRequest.delete(msg.id);
    if (!t || t.request !== msg.id) return; // dropped while loading
    if (!msg.arrays) {
      console.warn(`tile ${t.key}: ${msg.error}`);
      t.state = "idle";
      t.request = undefined;
      return this.report();
    }
    const a = msg.arrays;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(a.position, 3));
    geometry.setAttribute("normal", new BufferAttribute(a.normal, 3, true));
    geometry.setAttribute("color", new BufferAttribute(a.color, 3, true));
    geometry.setIndex(new BufferAttribute(a.index, 1));
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, this.material);
    mesh.position.set(t.i * this.size, 0, t.j * this.size);
    mesh.scale.y = 0.001;
    mesh.name = `tile ${t.key}`;
    this.group.add(mesh);
    t.mesh = mesh;
    t.state = "ready";
    t.request = undefined;
    t.born = performance.now();
    t.triangles = a.index.length / 3;
    this.report();
  }

  private drop(t: Tile) {
    if (t.state === "loading" && t.request !== undefined) {
      this.byRequest.delete(t.request);
      this.workers[t.request % this.workers.length]?.postMessage({ cancel: t.request });
    }
    if (t.mesh) {
      this.group.remove(t.mesh);
      t.mesh.geometry.dispose(); // frees the GPU buffers; the arrays go with the mesh
      t.mesh = undefined;
    }
    t.state = "idle";
    t.request = undefined;
    t.born = undefined;
  }

  private report() {
    let tiles = 0, buildings = 0, triangles = 0;
    for (const t of this.tiles) {
      if (t.state !== "ready") continue;
      tiles++;
      buildings += t.buildings;
      triangles += t.triangles ?? 0;
    }
    const stats = { tiles, buildings, loading: this.byRequest.size, triangles };
    const key = `${tiles}/${buildings}/${stats.loading}`;
    if (key === this.lastStats) return;
    this.lastStats = key;
    this.onStats(stats);
  }
}
