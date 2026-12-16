import { faceNormal } from "../core/geometry";
import { pushPullCommand, pushPullPreview } from "../core/pushPull";
import type { EntityId, Vec3 } from "../core/types";
import { closestOnLineToRay, dot, sub, type V3 } from "../core/vec";
import type { EditorState } from "../store/editorStore";
import { infer } from "./inference";
import { formatLength, type ToolPreview } from "./preview";
import type { Pick, Tool } from "./types";

/*
 * Push/Pull tool state machine:
 *   idle ──click a face──▶ dragging(face, base point, normal)
 *   dragging ──click / typed distance──▶ command, back to idle
 *   dragging ──Esc──▶ idle
 * The distance follows the pointer along the face normal; hovering an endpoint
 * aligns the face with that point's height.
 */
let faceId: EntityId | null = null;
let base: Vec3 = [0, 0, 0];
let normal: V3 = [0, 1, 0];
let distance = 0;
let aligned = false;

function reset(editor: EditorState) {
  faceId = null;
  distance = 0;
  aligned = false;
  editor.setPreview(null, null);
}

function measure(pick: Pick, editor: EditorState) {
  const snap = infer(editor.doc, pick);
  if (snap?.kind === "endpoint") {
    distance = dot(sub(snap.point, base), normal);
    aligned = true;
    return;
  }
  aligned = false;
  const onLine = closestOnLineToRay(base, normal, pick.ray);
  if (onLine) distance = onLine.t;
}

function publish(editor: EditorState, pick: Pick | null) {
  if (!faceId || !editor.doc.faces[faceId]) return;
  const [outer] = pushPullPreview(editor.doc, faceId, distance);
  const preview: ToolPreview = {
    polygon: outer.cap,
    segments: [
      ...outer.cap.map((p, i) => ({ from: p, to: outer.cap[(i + 1) % outer.cap.length], tone: "shape" as const })),
      ...outer.base.map((p, i) => ({ from: p, to: outer.cap[i], tone: "y" as const })),
    ],
    label: pick && aligned ? { text: "對齊端點高度", screen: pick.screen } : null,
  };
  editor.setPreview(preview, { label: "距離", value: formatLength(distance) });
}

function finish(editor: EditorState) {
  if (!faceId) return;
  const result = pushPullCommand(editor.doc, faceId, distance);
  if (result) editor.run(result.command);
  reset(editor);
}

export const pushPullTool: Tool = {
  id: "pushpull",
  label: "推拉",
  shortcut: "P",
  hint: {
    idle: "點一個面開始推拉；盒子的頂面會直接拉高，地面上的面會長成實體",
    busy: "移動滑鼠決定距離，再點一下完成；可輸入距離按 Enter；Esc 取消",
  },
  leftButtonOrbits: true,
  hoverTargets: ["face"],

  onMove({ pick }, editor) {
    if (!pick || !faceId) return;
    measure(pick, editor);
    publish(editor, pick);
  },

  onClick({ pick }, editor) {
    if (!pick) return;
    if (!faceId) {
      if (pick.hit.kind !== "face") return;
      faceId = pick.hit.id;
      base = pick.hit.point;
      normal = faceNormal(editor.doc, editor.doc.faces[faceId]);
      distance = 0;
      publish(editor, pick);
      return;
    }
    measure(pick, editor);
    finish(editor);
  },

  onMeasure(text, editor) {
    const value = Number.parseFloat(text);
    if (!Number.isFinite(value) || value === 0) return;
    // Typed distances follow the direction you were dragging in; a minus sign flips it.
    distance = value * (Math.sign(distance) || 1);
    finish(editor);
  },

  isBusy: () => faceId !== null,
  onCancel: reset,
};
