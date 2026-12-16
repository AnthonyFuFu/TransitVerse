import type { Command } from "./commands";
import { createDraft } from "./draft";
import type { EntityId, ModelDoc } from "./types";

/** A paint swatch. `color: null` is the default (unpainted) material. */
export type Material = { name: string; color: string | null };

/** Colours chosen to sit in the dusk palette: muted, so models read as a city maquette. */
export const materials: readonly Material[] = [
  { name: "預設", color: null },
  { name: "紙白", color: "#eef1f6" },
  { name: "混凝土", color: "#9a9ea6" },
  { name: "磚紅", color: "#b5654a" },
  { name: "木", color: "#b8895a" },
  { name: "草地", color: "#6f9a5b" },
  { name: "水", color: "#5b8fbf" },
  { name: "玻璃藍", color: "#7fa8c9" },
  { name: "號誌琥珀", color: "#ffb547" },
  { name: "夜靛", color: "#2c3858" },
];

export const DEFAULT_FACE_COLOR = "#aab6d2";

export function materialName(color: string | null) {
  return materials.find((m) => m.color === color)?.name ?? color ?? "預設";
}

/**
 * Paint faces (a group id paints every face in the group). Faces that already
 * have the colour are left out; null when nothing changes.
 */
export function paintCommand(doc: ModelDoc, ids: readonly EntityId[], color: string | null): Command | null {
  const draft = createDraft(doc);
  const faceIds = ids.flatMap((id) =>
    doc.groups[id] ? Object.values(doc.faces).filter((f) => f.group === id).map((f) => f.id) : [id],
  );
  for (const id of faceIds) {
    const face = doc.faces[id];
    if (!face || (face.color ?? null) === color) continue;
    const { color: _old, ...rest } = face;
    void _old;
    draft.put("faces", color ? { ...rest, color } : rest);
  }
  const command = draft.commit(`上色：${materialName(color)}`);
  return command.changes.length ? command : null;
}
