import type { EntityId, Vec3 } from "../core/types";
import type { Ray } from "../core/vec";
import type { EditorState } from "../store/editorStore";

export type ToolId = "select" | "line" | "rect" | "pushpull" | "paint" | "tape" | "move";

/** What the pointer is over, resolved by the viewer from raw raycast hits. */
export type Hit =
  | { kind: "face"; id: EntityId; point: Vec3 }
  | { kind: "edge"; id: EntityId; point: Vec3 }
  /**
   * Geometry outside the context being edited: a group seen from the top level
   * (group = its id), or top-level geometry seen from inside a group (group = null).
   * It can be snapped to, but not edited.
   */
  | { kind: "foreign"; group: EntityId | null; point: Vec3; faceId?: EntityId; edgeId?: EntityId }
  | { kind: "ground"; point: Vec3 }
  | { kind: "none" };

/** Everything a tool may need about the pointer, without touching three.js objects. */
export type Pick = {
  hit: Hit;
  ray: Ray;
  /** Pointer position in canvas pixels. */
  screen: [number, number];
  /** World → canvas pixels, for screen-space snapping. */
  project: (p: Vec3) => [number, number];
};

export type ToolEvent = {
  hit: Hit;
  pick: Pick | null;
  shift: boolean;
  /** Ctrl on Windows/Linux, ⌘ on macOS. */
  mod: boolean;
  /** Alt / ⌥. */
  alt: boolean;
};

/**
 * A tool is a small state machine fed by viewer events. Tools never touch
 * three.js objects; they read the editor state, publish a preview, and issue commands.
 */
export type Tool = {
  id: ToolId;
  label: string;
  shortcut: string;
  /** Status-bar instruction: when idle, and (optionally) mid-operation. */
  hint: { idle: string; busy?: string };
  /** Whether the left mouse button orbits the camera (clicks still reach the tool). */
  leftButtonOrbits: boolean;
  /** What the pointer highlights while this tool is idle. */
  hoverTargets?: readonly ("face" | "edge" | "group")[];
  /** Not built yet — shown disabled in the toolbar. */
  comingSoon?: boolean;
  onMove?: (event: ToolEvent, editor: EditorState) => void;
  onClick?: (event: ToolEvent, editor: EditorState) => void;
  onDoubleClick?: (event: ToolEvent, editor: EditorState) => void;
  /** Typed value from the measurements box (e.g. "2.5" or "3,2"), applied with Enter. */
  onMeasure?: (text: string, editor: EditorState) => void;
  /** Whether the tool is mid-operation (typed values apply, Escape cancels). */
  isBusy?: () => boolean;
  /** Escape, tool switch, undo/redo: drop whatever the tool is in the middle of. */
  onCancel?: (editor: EditorState) => void;
};

export function hintOf(tool: Tool, busy: boolean) {
  return (busy && tool.hint.busy) || tool.hint.idle;
}
