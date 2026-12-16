import { movePreviewSegments, moveCommand, verticesOf } from "../core/move";
import type { EntityId } from "../core/types";
import { normalize, scale, sub, type V3 } from "../core/vec";
import type { EditorState } from "../store/editorStore";
import { snapCaption, type Snap } from "./inference";
import { inferTracked as infer } from "./tracking";
import { formatLength, type ToolPreview } from "./preview";
import type { Pick, Tool } from "./types";

/*
 * Move tool state machine:
 *   idle ──click (on the selection, or on any face/edge)──▶ moving(base point)
 *   moving ──click / typed distance──▶ command, back to idle
 *   moving ──Esc──▶ idle
 * With nothing selected, the face or edge under the first click is moved.
 */
let moving: Set<EntityId> | null = null;
let base: Snap | null = null;
let current: Snap | null = null;

function reset(editor: EditorState) {
  moving = null;
  base = current = null;
  editor.setPreview(null, null);
}

const offsetOf = (): V3 => (base && current ? sub(current.point, base.point) : [0, 0, 0]);

function publish(editor: EditorState, pick: Pick | null) {
  if (!moving || !base) return;
  const offset = offsetOf();
  const preview: ToolPreview = {
    snap: current,
    segments: [
      ...movePreviewSegments(editor.doc, moving, offset).map((s) => ({
        from: s.from,
        to: s.to,
        tone: "shape" as const,
        dashed: s.stretched,
      })),
      ...(current ? [{ from: base.point, to: current.point, tone: current.axis ?? ("free" as const), dashed: true }] : []),
    ],
    label: pick && current && snapCaption(current) ? { text: snapCaption(current), screen: pick.screen } : null,
  };
  editor.setPreview(preview, { label: "距離", value: formatLength(Math.hypot(...offset)) });
}

function finish(editor: EditorState, offset: V3) {
  if (!moving) return;
  const command = moveCommand(editor.doc, moving, offset);
  reset(editor);
  if (command) editor.run(command);
}

export const moveTool: Tool = {
  id: "move",
  label: "移動",
  shortcut: "M",
  hint: {
    idle: "點選取的物件（或任一面／邊）當基準點開始移動",
    busy: "點目標位置；可輸入距離按 Enter；Esc 取消",
  },
  leftButtonOrbits: true,
  hoverTargets: ["face", "edge", "group"],

  onMove({ pick }, editor) {
    if (!pick) return;
    if (!moving || !base) return;
    current = infer(editor.doc, pick, { anchor: base.point, exclude: moving });
    publish(editor, pick);
  },

  onClick({ pick, hit }, editor) {
    if (!pick) return;
    if (moving && base) {
      const snap = infer(editor.doc, pick, { anchor: base.point, exclude: moving });
      if (snap) finish(editor, sub(snap.point, base.point));
      return;
    }
    // Start: the selection if the click is on it (or anything selected at all), else the hit entity.
    const { selection, doc } = editor;
    const targets =
      selection.length > 0
        ? selection
        : hit.kind === "face" || hit.kind === "edge"
          ? [hit.id]
          : hit.kind === "foreign" && hit.group && !editor.activeGroup
            ? [hit.group]
            : [];
    const vertices = verticesOf(doc, targets);
    if (vertices.size === 0) return;
    const snap = infer(doc, pick);
    if (!snap) return;
    moving = vertices;
    base = snap;
    current = snap;
    publish(editor, pick);
  },

  onMeasure(text, editor) {
    const length = Number.parseFloat(text);
    if (!moving || !base || !current || !Number.isFinite(length) || length === 0) return;
    const dir = offsetOf();
    if (Math.hypot(...dir) < 1e-9) return;
    finish(editor, scale(normalize(dir), length));
  },

  isBusy: () => moving !== null,
  onCancel: reset,
};

