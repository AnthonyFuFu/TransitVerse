import { createDraft } from "../core/draft";
import { faceNormal } from "../core/geometry";
import { addEdge, addFace, ensureVertex, type PointRef } from "../core/operations";
import type { Vec3 } from "../core/types";
import { add, dot, intersectRayPlane, planeAxes, scale, sub, type V3 } from "../core/vec";
import type { EditorState } from "../store/editorStore";
import { alignPoint, planeAxesOf, snapCaption, type Snap } from "./inference";
import { inferTracked as infer, trackedPoints } from "./tracking";
import { formatLength } from "./preview";
import type { Pick, Tool } from "./types";

/*
 * Rectangle tool state machine:
 *   idle ──click──▶ sizing(first corner, plane) ──click / typed "w,d"──▶ face, back to idle
 * The plane comes from the first click: the face under it, otherwise the ground.
 */
type Plane = { origin: Vec3; normal: V3; u: V3; v: V3 };

let first: Snap | null = null;
let plane: Plane | null = null;
let second: Snap | null = null;
let dims: [number, number] = [0, 0];

function reset(editor: EditorState) {
  first = null;
  plane = null;
  second = null;
  dims = [0, 0];
  editor.setPreview(null, null);
}

function planeFor(snap: Snap, pick: Pick, editor: EditorState): Plane {
  const faceId =
    snap.faceId ?? (pick.hit.kind === "face" ? pick.hit.id : pick.hit.kind === "foreign" ? pick.hit.faceId : undefined);
  const face = faceId ? editor.doc.faces[faceId] : undefined;
  const normal: V3 = face ? faceNormal(editor.doc, face) : [0, 1, 0];
  return { origin: snap.point, normal, ...planeAxes(normal) };
}

/** Second corner: snap to endpoints/midpoints projected onto the plane, else ray ∩ plane. */
function secondCorner(pick: Pick, editor: EditorState): Snap | null {
  if (!plane) return null;
  const snap = infer(editor.doc, pick);
  if (snap && (snap.kind === "endpoint" || snap.kind === "midpoint")) {
    const off = dot(sub(snap.point, plane.origin), plane.normal);
    const onPlane = Math.abs(off) < 1e-6;
    return {
      ...snap,
      point: sub(snap.point, scale(plane.normal, off)),
      vertexId: onPlane ? snap.vertexId : undefined,
      edgeId: onPlane ? snap.edgeId : undefined,
    };
  }
  const point = intersectRayPlane(pick.ray, plane.origin, plane.normal);
  if (!point) return null;
  // Line the corner up with nearby endpoints (stays on the plane: only in-plane axes move).
  const aligned = alignPoint(editor.doc, pick, point, planeAxesOf(plane.normal), {
    anchor: plane.origin,
    tracked: trackedPoints(),
  });
  return aligned ? { point: aligned.point, kind: "typed", align: aligned.align } : { point, kind: "typed" };
}

function corners([du, dv]: [number, number]): V3[] {
  const { origin: o, u, v } = plane!;
  return [
    [...o] as V3,
    add(o, scale(u, du)),
    add(add(o, scale(u, du)), scale(v, dv)),
    add(o, scale(v, dv)),
  ];
}

function publish(editor: EditorState, pick: Pick, snap: Snap | null) {
  if (!plane) {
    editor.setPreview(
      { snap, label: snap && snapCaption(snap) ? { text: snapCaption(snap), screen: pick.screen } : null },
      null,
    );
    return;
  }
  const c = corners(dims);
  editor.setPreview(
    {
      snap,
      polygon: c,
      segments: c.map((p, i) => ({ from: p, to: c[(i + 1) % 4], tone: "shape" as const })),
      label: snap && snapCaption(snap) ? { text: snapCaption(snap), screen: pick.screen } : null,
    },
    { label: "尺寸", value: `${formatLength(Math.abs(dims[0]))} × ${formatLength(Math.abs(dims[1]))}` },
  );
}

function finish(editor: EditorState) {
  if (!first || !plane || Math.abs(dims[0]) < 1e-4 || Math.abs(dims[1]) < 1e-4) return;
  const c = corners(dims);
  const refs: PointRef[] = [first, { point: c[1] }, second ?? { point: c[2] }, { point: c[3] }];
  const draft = createDraft(editor.doc, editor.activeGroup);
  const ids = refs.map((ref, i) => ensureVertex(draft, { ...ref, point: c[i] }));
  ids.forEach((a, i) => addEdge(draft, a, ids[(i + 1) % 4]));
  addFace(draft, ids, plane.normal);
  editor.run(draft.commit("矩形"));
  reset(editor);
}

export const rectTool: Tool = {
  id: "rect",
  label: "矩形",
  shortcut: "R",
  hint: {
    idle: "點擊第一個角；點在面上就畫在那個面上",
    busy: "點對角完成；或輸入「寬,深」後按 Enter；Esc 取消",
  },
  leftButtonOrbits: true,

  onMove({ pick }, editor) {
    if (!pick) return;
    if (!plane) {
      publish(editor, pick, infer(editor.doc, pick));
      return;
    }
    second = secondCorner(pick, editor);
    if (second) {
      const d = sub(second.point, plane.origin);
      dims = [dot(d, plane.u), dot(d, plane.v)];
    }
    publish(editor, pick, second);
  },

  onClick(event, editor) {
    const { pick } = event;
    if (!pick) return;
    if (!plane) {
      const snap = infer(editor.doc, pick);
      if (!snap) return;
      first = snap;
      plane = planeFor(snap, pick, editor);
      dims = [0, 0];
      publish(editor, pick, snap);
      return;
    }
    rectTool.onMove!(event, editor);
    finish(editor);
  },

  onMeasure(text, editor) {
    if (!plane) return;
    const [w, d] = text.split(/[,;\s]+/).map(Number.parseFloat);
    if (!(w > 0) || !(d > 0)) return;
    dims = [w * (Math.sign(dims[0]) || 1), d * (Math.sign(dims[1]) || 1)];
    second = null;
    finish(editor);
  },

  isBusy: () => first !== null,
  onCancel: reset,
};
