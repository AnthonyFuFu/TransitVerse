import type { Tool } from "./types";

export const selectTool: Tool = {
  id: "select",
  label: "選取",
  shortcut: "V",
  hint: { idle: "點擊選取，Shift 加選；拖曳旋轉，右鍵平移，滾輪縮放" },
  leftButtonOrbits: true,
  hoverTargets: ["face", "edge"],

  onClick({ hit, shift, mod }, editor) {
    if (hit.kind === "face" || hit.kind === "edge") {
      editor.select([hit.id], shift || mod ? "toggle" : "replace");
    } else if (!shift && !mod) {
      editor.clearSelection();
    }
  },

  onCancel(editor) {
    editor.clearSelection();
  },
};
