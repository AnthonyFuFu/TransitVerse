import type { Vec3 } from "../core/types";
import { distance, lerp, sub } from "../core/vec";
import type { EditorState } from "../store/editorStore";
import { snapCaption, type Snap } from "./inference";
import { inferTracked as infer } from "./tracking";
import { formatLength, type ToolPreview } from "./preview";
import type { Pick, Tool } from "./types";

/*
 * Tape measure — reads distances without changing the model:
 *   idle ──click──▶ measuring(from) ──click──▶ result kept on screen
 *                        │                         └─ click ─▶ new measurement
 *                        └─ Esc ─▶ idle
 */
let from: Snap | null = null;
let to: Snap | null = null;
let done = false;

const fmt = (n: number) => (Math.abs(n) < 0.005 ? "0" : n.toFixed(2));

function publish(editor: EditorState, pick: Pick | null, hover: Snap | null) {
  const end = done ? to : hover;
  const preview: ToolPreview = { snap: hover, segments: [] };
  let measure = null;
  if (from && end) {
    const d = distance(from.point, end.point);
    const [dx, dy, dz] = sub(end.point, from.point);
    preview.segments = [{ from: from.point, to: end.point, tone: done ? "shape" : (end.axis ?? "free"), dashed: true }];
    preview.dimension = {
      at: lerp(from.point, end.point, 0.5) as Vec3,
      text: formatLength(d),
      detail: `Δx ${fmt(dx)} · Δy ${fmt(dy)} · Δz ${fmt(dz)}`,
    };
    measure = { label: "距離", value: formatLength(d) };
  }
  if (hover && pick && snapCaption(hover)) preview.label = { text: snapCaption(hover), screen: pick.screen };
  editor.setPreview(preview, measure);
}

function reset(editor: EditorState) {
  from = to = null;
  done = false;
  editor.setPreview(null, null);
}

export const tapeTool: Tool = {
  id: "tape",
  label: "捲尺",
  shortcut: "T",
  hint: {
    idle: "點擊第一點開始量距離，會吸附端點、中點與軸向",
    busy: "點第二點量距離；再點開始新量測；Esc 清除",
  },
  leftButtonOrbits: true,

  onMove({ pick }, editor) {
    if (!pick) return;
    const anchor = from && !done ? from.point : null;
    publish(editor, pick, infer(editor.doc, pick, { anchor }));
  },

  onClick({ pick }, editor) {
    if (!pick) return;
    if (done) {
      from = to = null;
      done = false;
    }
    const snap = infer(editor.doc, pick, { anchor: from?.point });
    if (!snap) return;
    if (!from) from = snap;
    else {
      to = snap;
      done = true;
    }
    publish(editor, pick, snap);
  },

  isBusy: () => from !== null,
  onCancel: reset,
};
