"use client";

import { useEffect } from "react";
import { useEditor } from "../store/editorStore";
import { tools, toolById } from "../tools/registry";

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

const MEASURE_CHAR = /^[0-9.,;\- ]$/;

/** Studio keyboard shortcuts. Active only while the studio view is mounted. */
export function useShortcuts() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (isTyping(event.target)) return;
      const editor = useEditor.getState();
      const tool = toolById[editor.tool];
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === "z") {
        event.preventDefault();
        if (event.shiftKey) editor.redo();
        else editor.undo();
        return;
      }
      if (mod && key === "y") {
        event.preventDefault();
        editor.redo();
        return;
      }
      if (mod && key === "g") {
        event.preventDefault();
        if (event.shiftKey) editor.explodeSelection();
        else editor.makeGroup();
        return;
      }
      if (mod) return;

      // Measurements box: type a length (or "w,d") while a tool is mid-operation.
      if (tool.isBusy?.() && tool.onMeasure) {
        if (MEASURE_CHAR.test(event.key)) {
          event.preventDefault();
          editor.setTyped(editor.typed + event.key);
          return;
        }
        if (key === "backspace" && editor.typed) {
          event.preventDefault();
          editor.setTyped(editor.typed.slice(0, -1));
          return;
        }
        if (key === "enter" && editor.typed.trim()) {
          event.preventDefault();
          const text = editor.typed;
          editor.setTyped("");
          tool.onMeasure(text, useEditor.getState());
          return;
        }
      }

      if (key === "delete" || key === "backspace") {
        event.preventDefault();
        editor.eraseSelection();
      } else if (key === "escape") {
        editor.cancelTool();
      } else if (key === "z") {
        editor.viewApi?.fitAll();
      } else if (key === "o") {
        editor.setProjection(editor.projection === "perspective" ? "orthographic" : "perspective");
      } else {
        const next = tools.find((t) => t.shortcut.toLowerCase() === key && !t.comingSoon);
        if (next) editor.setTool(next.id);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
