"use client";

import { create } from "zustand";
import type { Command } from "../core/commands";
import { emptyHistory, execute, redo, undo, type History } from "../core/history";
import { explodeGroupCommand, makeGroupCommand } from "../core/groups";
import { addBoxCommand, eraseCommand } from "../core/operations";
import { applyCommand } from "../core/commands";
import { createDraft } from "../core/draft";
import { emptyDoc, entityKinds, kindOf, type EntityId, type ModelDoc, type Vec3 } from "../core/types";
import type { Measure, ToolPreview } from "../tools/preview";
import { toolById } from "../tools/registry";
import { clearTracking } from "../tools/tracking";
import type { ToolId } from "../tools/types";
import type { BooleanOp } from "../csg/boolean";

export type ViewName = "iso" | "top" | "front";

/** Imperative camera actions, registered by the viewer from inside the Canvas. */
export type ViewApi = {
  setView: (view: ViewName) => void;
  fitAll: () => void;
  /** Where the camera looks and how much it shows, to carry across a camera switch. */
  snapshot: () => ViewSnapshot;
};

/** `height`: world size visible at the target, top to bottom of the viewport. */
export type ViewSnapshot = { position: Vec3; target: Vec3; height: number };

/** Perspective (with a field of view) or orthographic ("無透視", parallel projection). */
export type Projection = "perspective" | "orthographic";

export type SelectMode = "replace" | "toggle";

/** Autosave status, shown in the view bar. */
export type SaveState = "loading" | "saved" | "saving" | "error";

export type EditorState = {
  doc: ModelDoc;
  history: History;
  selection: readonly EntityId[];
  hover: EntityId | null;
  tool: ToolId;
  /** Pointer position on the ground plane, for the status bar and (later) drawing tools. */
  cursor: Vec3 | null;
  viewApi: ViewApi | null;
  /** The active tool's in-progress drawing (rubber band, snap marker…). */
  preview: ToolPreview | null;
  /** Live dimension shown in the measurements box. */
  measure: Measure | null;
  /** Text typed into the measurements box, applied with Enter. */
  typed: string;
  /** Whether the active tool is mid-operation (mirrors tool.isBusy for React). */
  toolBusy: boolean;
  /** False until the saved model has been read from storage (or found missing). */
  hydrated: boolean;
  saveState: SaveState;
  /** Paint bucket colour; null paints the default material. */
  paintColor: string | null;
  /** The group being edited (double-clicked into); null = top level. */
  activeGroup: EntityId | null;
  /** A boolean is being computed (the CSG module loads on first use). */
  booleanBusy: boolean;
  /** A short message for the user, e.g. why a boolean couldn't run. Clears itself. */
  notice: string | null;
  projection: Projection;
  /** Vertical field of view in degrees for the perspective camera: the strength of perspective. */
  fov: number;
  /** View to restore once the new camera is in place (set when switching projection). */
  pendingView: ViewSnapshot | null;

  run: (command: Command) => void;
  undo: () => void;
  redo: () => void;
  select: (ids: readonly EntityId[], mode?: SelectMode) => void;
  clearSelection: () => void;
  eraseSelection: () => void;
  setTool: (tool: ToolId) => void;
  setHover: (id: EntityId | null) => void;
  setCursor: (point: Vec3 | null) => void;
  registerView: (api: ViewApi | null) => void;
  setPreview: (preview: ToolPreview | null, measure: Measure | null) => void;
  setTyped: (typed: string) => void;
  /** Escape: cancel the active tool's operation. */
  cancelTool: () => void;
  /** Replace the document with a loaded one (no undo history). */
  hydrate: (doc: ModelDoc | null) => void;
  setSaveState: (state: SaveState) => void;
  /** Clear the model. Undoable, so nothing is lost by accident. */
  newFile: () => void;
  setPaintColor: (color: string | null) => void;
  enterGroup: (id: EntityId) => void;
  exitGroup: () => void;
  /** Group the selection (⌘G). */
  makeGroup: () => void;
  /** Dissolve the selected groups (⌘⇧G). */
  explodeSelection: () => void;
  /** Union / subtract / intersect the two selected groups (first selected − second). */
  runBoolean: (op: BooleanOp) => Promise<void>;
  showNotice: (text: string) => void;
  setProjection: (projection: Projection) => void;
  setFov: (fov: number) => void;
};

/** Drop selected/hovered ids (and the open group) that no longer exist after the document changed. */
function prune(state: Pick<EditorState, "selection" | "hover" | "activeGroup">, doc: ModelDoc) {
  return {
    selection: state.selection.filter((id) => kindOf(doc, id) !== null),
    hover: state.hover && kindOf(doc, state.hover) ? state.hover : null,
    activeGroup: state.activeGroup && doc.groups[state.activeGroup] ? state.activeGroup : null,
  };
}

/** An in-progress drawing may reference geometry that undo/redo removes. */
function cancelIfBusy(s: EditorState) {
  const tool = toolById[s.tool];
  if (tool.isBusy?.()) {
    tool.onCancel?.(s);
    s.setTyped("");
  }
}

// A starter box so the empty scene has something to select. It is not in the
// undo history: the document simply starts with it.
const initialDoc = applyCommand(emptyDoc, addBoxCommand([-1, 0, -1], [2, 2.4, 2]));

export const FOV_MIN = 15;
export const FOV_MAX = 90;

let noticeTimer: ReturnType<typeof setTimeout> | undefined;

export const useEditor = create<EditorState>()((set, get) => ({
  doc: initialDoc,
  history: emptyHistory,
  selection: [],
  hover: null,
  tool: "select",
  cursor: null,
  viewApi: null,
  preview: null,
  measure: null,
  typed: "",
  toolBusy: false,
  hydrated: false,
  saveState: "loading",
  paintColor: "#b5654a",
  activeGroup: null,
  booleanBusy: false,
  notice: null,
  projection: "perspective",
  fov: 40,
  pendingView: null,

  run: (command) =>
    set((s) => {
      const next = execute(s.doc, s.history, command);
      return { ...next, ...prune(s, next.doc) };
    }),
  undo: () => {
    cancelIfBusy(get());
    set((s) => {
      const next = undo(s.doc, s.history);
      return { ...next, ...prune(s, next.doc) };
    });
  },
  redo: () => {
    cancelIfBusy(get());
    set((s) => {
      const next = redo(s.doc, s.history);
      return { ...next, ...prune(s, next.doc) };
    });
  },

  select: (ids, mode = "replace") =>
    set((s) => {
      if (mode === "replace") return { selection: [...ids] };
      const current = new Set(s.selection);
      for (const id of ids) {
        if (current.has(id)) current.delete(id);
        else current.add(id);
      }
      return { selection: [...current] };
    }),
  clearSelection: () => set((s) => (s.selection.length ? { selection: [] } : s)),
  eraseSelection: () => {
    const { doc, selection, run } = get();
    if (selection.length) run(eraseCommand(doc, selection));
  },

  setTool: (tool) => {
    const s = get();
    if (s.tool === tool) return;
    toolById[s.tool].onCancel?.(s);
    clearTracking();
    set({ tool, preview: null, measure: null, typed: "", hover: null, toolBusy: false });
  },
  setHover: (hover) => set((s) => (s.hover === hover ? s : { hover })),
  setCursor: (cursor) => set({ cursor }),
  registerView: (viewApi) => set({ viewApi }),
  // Tools publish a preview whenever their state changes, so busy is refreshed here.
  setPreview: (preview, measure) =>
    set((s) => ({ preview, measure, toolBusy: toolById[s.tool].isBusy?.() ?? false })),
  setTyped: (typed) => set({ typed }),
  hydrate: (doc) =>
    set((s) => ({
      doc: doc ?? s.doc,
      history: emptyHistory,
      selection: [],
      hover: null,
      activeGroup: null,
      hydrated: true,
      saveState: "saved",
    })),
  setSaveState: (saveState) => set({ saveState }),
  newFile: () => {
    const { doc, run, tool } = get();
    toolById[tool].onCancel?.(get());
    const draft = createDraft(doc);
    for (const kind of entityKinds) for (const id of Object.keys(doc[kind])) draft.remove(kind, id);
    run(draft.commit("新檔案"));
  },
  setPaintColor: (paintColor) => set({ paintColor }),
  enterGroup: (id) => {
    const s = get();
    if (!s.doc.groups[id]) return;
    toolById[s.tool].onCancel?.(s);
    set({ activeGroup: id, selection: [], hover: null });
  },
  exitGroup: () => {
    const s = get();
    if (!s.activeGroup) return;
    toolById[s.tool].onCancel?.(s);
    // Leave with the group selected, as SketchUp does.
    set({ selection: [s.activeGroup], activeGroup: null, hover: null });
  },
  makeGroup: () => {
    const { doc, selection, activeGroup, run } = get();
    const result = makeGroupCommand(doc, selection, activeGroup);
    if (!result) return;
    run(result.command);
    set({ selection: [result.groupId] });
  },
  explodeSelection: () => {
    const { doc, selection, run } = get();
    const groups = selection.filter((id) => doc.groups[id]);
    if (!groups.length) return;
    let next = doc;
    const draft = createDraft(doc);
    for (const id of groups) {
      const command = explodeGroupCommand(next, id);
      if (!command) continue;
      next = applyCommand(next, command);
      for (const c of command.changes) {
        if (c.after) draft.put(c.kind, c.after);
        else draft.remove(c.kind, c.id);
      }
    }
    run(draft.commit("解散群組"));
    set({ selection: [] });
  },
  runBoolean: async (op) => {
    const { doc, selection, booleanBusy } = get();
    const groups = selection.filter((id) => doc.groups[id]);
    if (booleanBusy || groups.length !== 2) return;
    set({ booleanBusy: true });
    try {
      // Loaded on demand: three-bvh-csg isn't part of the studio's first download.
      const { booleanCommand } = await import("../csg/boolean");
      // The document may have changed while the module loaded.
      const current = get().doc;
      if (current !== doc) return;
      const result = booleanCommand(current, groups[0], groups[1], op);
      if ("error" in result) {
        get().showNotice(result.error);
        return;
      }
      get().run(result.command);
      set({ selection: [result.groupId] });
    } catch (error) {
      console.error(error);
      get().showNotice("布林運算失敗");
    } finally {
      set({ booleanBusy: false });
    }
  },
  showNotice: (text) => {
    set({ notice: text });
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => set({ notice: null }), 4000);
  },
  setProjection: (projection) => {
    const s = get();
    if (s.projection === projection) return;
    set({ projection, pendingView: s.viewApi?.snapshot() ?? null });
  },
  setFov: (fov) => set({ fov: Math.min(FOV_MAX, Math.max(FOV_MIN, fov)) }),
  cancelTool: () => {
    const s = get();
    set({ typed: "" });
    // Escape with nothing in progress and nothing selected steps out of a group.
    if (!s.toolBusy && s.selection.length === 0 && s.activeGroup) {
      s.exitGroup();
      return;
    }
    toolById[s.tool].onCancel?.(s);
  },
}));

// Dev-only handle for debugging and automated checks in the browser console.
if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
  (window as unknown as { __editor: typeof useEditor }).__editor = useEditor;
}
