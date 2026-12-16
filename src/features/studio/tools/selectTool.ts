import type { Tool } from "./types";

export const selectTool: Tool = {
  id: "select",
  label: "選取",
  shortcut: "V",
  hint: { idle: "點擊選取，Shift 加選，雙擊進入群組；右鍵拖曳旋轉，中鍵平移" },
  hoverTargets: ["face", "edge", "group"],

  onClick({ hit, shift, mod }, editor) {
    const mode = shift || mod ? "toggle" : "replace";
    if (hit.kind === "face" || hit.kind === "edge") {
      editor.select([hit.id], mode);
    } else if (hit.kind === "foreign" && hit.group && !editor.activeGroup) {
      editor.select([hit.group], mode);
    } else if (!shift && !mod) {
      editor.clearSelection();
    }
  },

  onDoubleClick({ hit }, editor) {
    if (hit.kind === "foreign" && hit.group && !editor.activeGroup) editor.enterGroup(hit.group);
    // Double-clicking anything outside the open group steps back out.
    else if (editor.activeGroup && hit.kind !== "face" && hit.kind !== "edge") editor.exitGroup();
  },

  onCancel(editor) {
    editor.clearSelection();
  },
};
