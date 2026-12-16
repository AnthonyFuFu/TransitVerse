import type { EntityId, ModelDoc, Vec3 } from "../core/types";
import { add, closestOnLineToRay, closestOnSegmentToRay, lerp, same, type V3 } from "../core/vec";
import type { Pick } from "./types";

/**
 * Inference engine: turns a raw pointer pick into the point a SketchUp user
 * would expect — snapping to endpoints and midpoints, locking to axes from the
 * last point, or landing on an edge, a face, or the ground.
 */
export type Axis = "x" | "y" | "z";
export type SnapKind = "endpoint" | "midpoint" | "axis" | "onEdge" | "onFace" | "ground" | "typed";

export type Snap = {
  point: Vec3;
  kind: SnapKind;
  vertexId?: EntityId;
  edgeId?: EntityId;
  faceId?: EntityId;
  axis?: Axis;
};

const SNAP_PX = 12;
const AXIS_PX = 10;
const AXIS_SLOPE = 0.12;

export const axisDirs: Record<Axis, V3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

export const snapLabels: Record<SnapKind, string> = {
  endpoint: "端點",
  midpoint: "中點",
  axis: "",
  onEdge: "在邊上",
  onFace: "在面上",
  ground: "",
  typed: "",
};
export const axisLabels: Record<Axis, string> = { x: "沿 X 軸", y: "垂直（Y 軸）", z: "沿 Z 軸" };

const px = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

type Options = {
  /** The previous point; enables axis locking and blocks zero-length results. */
  anchor?: Vec3 | null;
};

export function infer(doc: ModelDoc, pick: Pick, { anchor }: Options = {}): Snap | null {
  const { screen, project, hit, ray } = pick;
  const notAnchor = (p: Vec3) => !anchor || !same(p, anchor);

  // 1. Endpoints
  let best: { d: number; snap: Snap } | null = null;
  for (const v of Object.values(doc.vertices)) {
    if (!notAnchor(v.p)) continue;
    const d = px(project(v.p), screen);
    if (d < SNAP_PX && (!best || d < best.d)) {
      best = { d, snap: { point: v.p, kind: "endpoint", vertexId: v.id } };
    }
  }
  if (best) return best.snap;

  // 2. Midpoints
  for (const e of Object.values(doc.edges)) {
    const mid = lerp(doc.vertices[e.a].p, doc.vertices[e.b].p, 0.5);
    if (!notAnchor(mid)) continue;
    const d = px(project(mid), screen);
    if (d < SNAP_PX && (!best || d < best.d)) {
      best = { d, snap: { point: mid, kind: "midpoint", edgeId: e.id } };
    }
  }
  if (best) return best.snap;

  // 3. Axis lock from the anchor: the pointer lies close to an axis line on screen.
  if (anchor) {
    const s0 = project(anchor);
    const w: [number, number] = [screen[0] - s0[0], screen[1] - s0[1]];
    if (Math.hypot(...w) > 8) {
      let axisBest: { d: number; axis: Axis } | null = null;
      for (const axis of Object.keys(axisDirs) as Axis[]) {
        const s1 = project(add(anchor, axisDirs[axis]));
        const v: [number, number] = [s1[0] - s0[0], s1[1] - s0[1]];
        const len = Math.hypot(...v);
        if (len < 1e-3) continue; // axis points straight at the camera
        const perp = Math.abs(v[0] * w[1] - v[1] * w[0]) / len;
        // Fixed pixels near the anchor, a fixed angle (~7°) further out: perspective
        // tilts axis lines on screen, and hands drift more over long moves.
        const tolerance = Math.max(AXIS_PX, Math.hypot(...w) * AXIS_SLOPE);
        if (perp < tolerance && (!axisBest || perp < axisBest.d)) axisBest = { d: perp, axis };
      }
      if (axisBest) {
        const onLine = closestOnLineToRay(anchor, axisDirs[axisBest.axis], ray);
        if (onLine && notAnchor(onLine.point)) {
          return { point: onLine.point, kind: "axis", axis: axisBest.axis };
        }
      }
    }
  }

  // 4. On an edge, a face, or the ground
  if (hit.kind === "edge") {
    const e = doc.edges[hit.id];
    if (e) {
      const point = closestOnSegmentToRay(doc.vertices[e.a].p, doc.vertices[e.b].p, ray);
      return { point, kind: "onEdge", edgeId: e.id };
    }
  }
  if (hit.kind === "face") return { point: hit.point, kind: "onFace", faceId: hit.id };
  if (hit.kind === "ground") return { point: hit.point, kind: "ground" };
  return null;
}

export function snapCaption(snap: Snap | null): string {
  if (!snap) return "";
  return snap.kind === "axis" && snap.axis ? axisLabels[snap.axis] : snapLabels[snap.kind];
}
