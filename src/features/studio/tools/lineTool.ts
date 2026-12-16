import { createDraft } from "../core/draft";
import { loopPoints, planeOf } from "../core/geometry";
import { addEdge, addFace, ensureVertex } from "../core/operations";
import type { EntityId, Vec3 } from "../core/types";
import { add, distance, dot, normalize, scale, sub } from "../core/vec";
import type { EditorState } from "../store/editorStore";
import { snapCaption, type Snap } from "./inference";
import { inferTracked as infer } from "./tracking";
import { formatLength, type ToolPreview } from "./preview";
import type { Pick, Tool } from "./types";

/*
 * Line tool state machine:
 *   idle ──click──▶ drawing(anchor) ──click──▶ edge created, anchor moves on
 *                       │                  └─ click on chain start ─▶ face, back to idle
 *                       └─ Esc ─▶ idle
 */
let anchor: Snap | null = null;
let chain: EntityId[] = [];
let current: Snap | null = null;
let lastPick: Pick | null = null;

function reset(editor: EditorState) {
  anchor = null;
  chain = [];
  current = null;
  editor.setPreview(null, null);
}

function publish(editor: EditorState, pick: Pick) {
  const preview: ToolPreview = {
    snap: current,
    segments:
      anchor && current
        ? [{ from: anchor.point, to: current.point, tone: current.axis ?? "free" }]
        : [],
    label: current && snapCaption(current) ? { text: snapCaption(current), screen: pick.screen } : null,
  };
  const measure =
    anchor && current ? { label: "長度", value: formatLength(distance(anchor.point, current.point)) } : null;
  editor.setPreview(preview, measure);
}

/** Faces made by closing a loop: horizontal ones face up, others face the viewer. */
function preferredNormal(points: Vec3[], pick: Pick | null): Vec3 | undefined {
  const n = planeOf(points);
  if (!n) return undefined;
  if (Math.abs(n[1]) > 0.99) return [0, 1, 0];
  if (!pick) return n;
  const toViewer = sub(pick.ray.origin, points[0]);
  return dot(n, toViewer) >= 0 ? n : scale(n, -1);
}

function place(snap: Snap, editor: EditorState, pick: Pick | null) {
  if (!anchor) {
    anchor = snap;
    return;
  }
  const draft = createDraft(editor.doc, editor.activeGroup);
  const a = ensureVertex(draft, anchor);
  const b = ensureVertex(draft, snap);
  if (a === b) return;
  addEdge(draft, a, b);
  if (chain.length === 0) chain = [a];

  const closes = b === chain[0] && chain.length >= 3;
  if (closes) {
    addFace(draft, chain, preferredNormal(loopPoints(draft.doc, chain), pick));
    editor.run(draft.commit("畫線並封閉成面"));
    reset(editor);
    return;
  }
  editor.run(draft.commit("畫線"));
  chain.push(b);
  anchor = { point: snap.point, kind: "endpoint", vertexId: b };
}

export const lineTool: Tool = {
  id: "line",
  label: "畫線",
  shortcut: "L",
  hint: {
    idle: "點擊起點開始畫線，會自動吸附端點、中點與軸向",
    busy: "點下一點；點回起點封閉成面；輸入長度按 Enter；Esc 結束",
  },
  leftButtonOrbits: true,

  onMove({ pick }, editor) {
    if (!pick) return;
    lastPick = pick;
    current = infer(editor.doc, pick, { anchor: anchor?.point });
    publish(editor, pick);
  },

  onClick({ pick }, editor) {
    if (!pick) return;
    const snap = infer(editor.doc, pick, { anchor: anchor?.point });
    if (!snap) return;
    place(snap, editor, pick);
    current = snap;
    publish(editor, pick);
  },

  onMeasure(text, editor) {
    const length = Number.parseFloat(text);
    if (!anchor || !current || !(length > 0)) return;
    const dir = sub(current.point, anchor.point);
    if (Math.hypot(...dir) < 1e-9) return;
    const point = add(anchor.point, scale(normalize(dir), length));
    place({ point, kind: "typed" }, editor, lastPick);
    if (lastPick && anchor) {
      current = { point, kind: "typed" };
      publish(editor, lastPick);
    }
  },

  isBusy: () => anchor !== null,
  onCancel: reset,
};
