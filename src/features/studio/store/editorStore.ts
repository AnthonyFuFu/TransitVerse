"use client";

import { create } from "zustand";
import type { Command } from "../core/commands";
import { emptyHistory, execute, redo, undo, type History } from "../core/history";
import { addBoxCommand, eraseCommand } from "../core/operations";
import { applyCommand } from "../core/commands";
import { emptyDoc, kindOf, type EntityId, type ModelDoc, type Vec3 } from "../core/types";
import type { Measure, ToolPreview } from "../tools/preview";
import { toolById } from "../tools/registry";
import type { ToolId } from "../tools/types";

export type ViewName = "iso" | "top" | "front";

/** Imperative camera actions, registered by the viewer from inside the Canvas. */
export type ViewApi = {
  setView: (view: ViewName) => void;
  fitAll: () => void;
};

export type SelectMode = "replace" | "toggle";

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
};

/** Drop selected/hovered ids that no longer exist after the document changed. */
function prune(state: Pick<EditorState, "selection" | "hover">, doc: ModelDoc) {
  return {
    selection: state.selection.filter((id) => kindOf(doc, id) !== null),
    hover: state.hover && kindOf(doc, state.hover) ? state.hover : null,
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
    set({ tool, preview: null, measure: null, typed: "", hover: null, toolBusy: false });
  },
  setHover: (hover) => set((s) => (s.hover === hover ? s : { hover })),
  setCursor: (cursor) => set({ cursor }),
  registerView: (viewApi) => set({ viewApi }),
  // Tools publish a preview whenever their state changes, so busy is refreshed here.
  setPreview: (preview, measure) =>
    set((s) => ({ preview, measure, toolBusy: toolById[s.tool].isBusy?.() ?? false })),
  setTyped: (typed) => set({ typed }),
  cancelTool: () => {
    const s = get();
    set({ typed: "" });
    toolById[s.tool].onCancel?.(s);
  },
}));

// Dev-only handle for debugging and automated checks in the browser console.
if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
  (window as unknown as { __editor: typeof useEditor }).__editor = useEditor;
}
