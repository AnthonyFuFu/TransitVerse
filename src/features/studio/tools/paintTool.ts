import { paintCommand } from "../core/materials";
import type { Tool } from "./types";

/**
 * Paint bucket. Click a face to paint it; if that face is part of the selection,
 * the whole selection is painted. Shift paints every face of the same colour,
 * Alt picks up the clicked face's colour.
 */
export const paintTool: Tool = {
  id: "paint",
  label: "油漆桶",
  shortcut: "B",
  hint: { idle: "點擊面上色；Shift 取代同色的所有面，Alt 吸取顏色" },
  leftButtonOrbits: true,
  hoverTargets: ["face", "group"],

  onClick({ hit, shift, alt }, editor) {
    // A group seen from outside is painted as a whole.
    if (hit.kind === "foreign" && hit.group && !editor.activeGroup) {
      if (alt) return;
      const command = paintCommand(editor.doc, [hit.group], editor.paintColor);
      if (command) editor.run(command);
      return;
    }
    if (hit.kind !== "face") return;
    const { doc, selection, paintColor } = editor;
    const face = doc.faces[hit.id];
    if (!face) return;

    if (alt) {
      editor.setPaintColor(face.color ?? null);
      return;
    }

    let targets: string[];
    if (shift) {
      const color = face.color ?? null;
      targets = Object.values(doc.faces)
        .filter((f) => (f.color ?? null) === color)
        .map((f) => f.id);
    } else if (selection.includes(face.id)) {
      targets = selection.filter((id) => id in doc.faces);
    } else {
      targets = [face.id];
    }
    const command = paintCommand(doc, targets, paintColor);
    if (command) editor.run(command);
  },
};


