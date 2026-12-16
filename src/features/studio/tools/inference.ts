import { faceNormal } from "../core/geometry";
import type { EntityId, ModelDoc, Vec3 } from "../core/types";
import { add, closestOnLineToRay, closestOnSegmentToRay, intersectRayPlane, lerp, same, type V3 } from "../core/vec";
import type { Pick } from "./types";

/**
 * Inference engine: turns a raw pointer pick into the point a SketchUp user
 * would expect — snapping to endpoints and midpoints, locking to axes from the
 * last point, or landing on an edge, a face, or the ground — and lining the
 * point up with nearby endpoints ("aligned"), shown as dotted guide lines.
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
  /**
   * Reference points this point lines up with: `coord` is the coordinate the
   * point shares with `ref` (e.g. "z": same Z as that corner).
   */
  align?: { ref: Vec3; coord: Axis }[];
};

const SNAP_PX = 12;
const AXIS_PX = 10;
const AXIS_SLOPE = 0.12;
const ALIGN_PX = 8;
/** Endpoints this close to the pointer on screen are used as alignment references. */
const NEAR_PX = 200;
const MAX_REFS = 32;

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
  /**
   * Vertices that are being moved: they, and the edges and faces touching them,
   * are ignored — you can't snap something onto itself.
   */
  exclude?: ReadonlySet<EntityId>;
  /** Points the user hovered recently: alignment references even when far away. */
  tracked?: readonly Vec3[];
};

/** Alignment references: endpoints near the pointer, plus recently hovered ones. */
function referencesFor(doc: ModelDoc, pick: Pick, { anchor, exclude, tracked = [] }: Options): Vec3[] {
  const near = Object.values(doc.vertices)
    .filter((v) => !exclude?.has(v.id))
    .map((v) => ({ p: v.p, d: px(pick.project(v.p), pick.screen) }))
    .filter((x) => x.d < NEAR_PX)
    .sort((a, b) => a.d - b.d)
    .slice(0, MAX_REFS)
    .map((x) => x.p);
  const refs: Vec3[] = [];
  for (const p of [...tracked, ...near]) {
    if (anchor && same(p, anchor)) continue; // lining up with the anchor is the axis lock's job
    if (!refs.some((r) => same(r, p))) refs.push(p);
  }
  return refs;
}

const withCoord = (p: Vec3, axis: Axis, value: number): V3 => {
  const out: V3 = [p[0], p[1], p[2]];
  out[axisIndex[axis]] = value;
  return out;
};
const axisIndex: Record<Axis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };

/**
 * Line a point up with reference points. `free` are the coordinates the point
 * may change without leaving its constraint (the axis it is locked to, or the
 * two in-plane axes of the ground / an axis-aligned face). For each, take the
 * reference whose coordinate lands closest on screen, if within a few pixels.
 */
export function alignPoint(
  doc: ModelDoc,
  pick: Pick,
  base: Vec3,
  free: readonly Axis[],
  options: Options = {},
): { point: V3; align: { ref: Vec3; coord: Axis }[] } | null {
  if (!free.length) return null;
  const refs = referencesFor(doc, pick, options);
  const at = pick.project(base);
  let point: V3 = [base[0], base[1], base[2]];
  const align: { ref: Vec3; coord: Axis }[] = [];
  for (const coord of free) {
    let best: { d: number; ref: Vec3 } | null = null;
    for (const ref of refs) {
      const i = axisIndex[coord];
      if (Math.abs(ref[i] - base[i]) < 1e-9) {
        best = { d: 0, ref };
        break;
      }
      const d = px(pick.project(withCoord(base, coord, ref[i])), at);
      if (d < ALIGN_PX && (!best || d < best.d)) best = { d, ref };
    }
    if (best) {
      point = withCoord(point, coord, best.ref[axisIndex[coord]]);
      align.push({ ref: best.ref, coord });
    }
  }
  if (!align.length) return null;
  if (options.anchor && same(point, options.anchor)) return null;
  return { point, align };
}

/** The in-plane axes of a plane, if it is axis-aligned (ground, walls, box faces). */
export function planeAxesOf(normal: Vec3): Axis[] {
  const k = (Object.keys(axisDirs) as Axis[]).find((a) => Math.abs(normal[axisIndex[a]]) > 0.9999);
  return k ? (Object.keys(axisDirs) as Axis[]).filter((a) => a !== k) : [];
}

export function infer(doc: ModelDoc, pick: Pick, options: Options = {}): Snap | null {
  const snap = inferBase(doc, pick, options);
  if (!snap) return null;
  // Endpoints, midpoints and edges are exact already; points with freedom left
  // (along a locked axis, or anywhere on a flat surface) can line up with corners.
  let free: Axis[] = [];
  if (snap.kind === "axis" && snap.axis) free = [snap.axis];
  else if (snap.kind === "ground") free = ["x", "z"];
  else if (snap.kind === "onFace" && snap.faceId && doc.faces[snap.faceId]) {
    free = planeAxesOf(faceNormal(doc, doc.faces[snap.faceId]));
  }
  const aligned = alignPoint(doc, pick, snap.point, free, options);
  return aligned ? { ...snap, point: aligned.point, align: aligned.align } : snap;
}

function inferBase(doc: ModelDoc, pick: Pick, { anchor, exclude }: Options = {}): Snap | null {
  const { screen, project, ray } = pick;
  const notAnchor = (p: Vec3) => !anchor || !same(p, anchor);
  const moving = (id: EntityId) => exclude?.has(id) ?? false;
  const edgeMoving = (e: { a: EntityId; b: EntityId }) => moving(e.a) || moving(e.b);
  let hit = pick.hit;
  if (exclude?.size) {
    const blocked =
      (hit.kind === "edge" && doc.edges[hit.id] && edgeMoving(doc.edges[hit.id])) ||
      (hit.kind === "face" && doc.faces[hit.id] && doc.faces[hit.id].loop.some(moving));
    if (blocked) {
      // Look through the moving geometry to the ground behind it.
      const g = intersectRayPlane(ray, [0, 0, 0], [0, 1, 0]);
      hit = g ? { kind: "ground", point: g } : { kind: "none" };
    }
  }

  // 1. Endpoints
  let best: { d: number; snap: Snap } | null = null;
  for (const v of Object.values(doc.vertices)) {
    if (!notAnchor(v.p) || moving(v.id)) continue;
    const d = px(project(v.p), screen);
    if (d < SNAP_PX && (!best || d < best.d)) {
      best = { d, snap: { point: v.p, kind: "endpoint", vertexId: v.id } };
    }
  }
  if (best) return best.snap;

  // 2. Midpoints
  for (const e of Object.values(doc.edges)) {
    if (edgeMoving(e)) continue;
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
  if (hit.kind === "foreign") {
    // Snap onto geometry in another context, but never bind to it (no split, no hole).
    const e = hit.edgeId ? doc.edges[hit.edgeId] : undefined;
    if (e) return { point: closestOnSegmentToRay(doc.vertices[e.a].p, doc.vertices[e.b].p, ray), kind: "onEdge" };
    return { point: hit.point, kind: "onFace", faceId: hit.faceId };
  }
  if (hit.kind === "ground") return { point: hit.point, kind: "ground" };
  return null;
}

export function snapCaption(snap: Snap | null): string {
  if (!snap) return "";
  const base = snap.kind === "axis" && snap.axis ? axisLabels[snap.axis] : snapLabels[snap.kind];
  if (!snap.align?.length) return base;
  const what = snap.align.length > 1 ? "對齊兩個端點" : "對齊端點";
  return base ? `${base} · ${what}` : what;
}
