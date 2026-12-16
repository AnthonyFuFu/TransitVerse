import type { Command } from "./commands";
import { createDraft } from "./draft";
import { loopsOf, type EntityId, type ModelDoc, type Vec3 } from "./types";
import { add, type V3 } from "./vec";

/** The vertices an entity selection is made of (faces → loop vertices, edges → ends, groups → all). */
export function verticesOf(doc: ModelDoc, ids: readonly EntityId[]): Set<EntityId> {
  const out = new Set<EntityId>();
  for (const id of ids) {
    if (doc.groups[id]) {
      for (const v of Object.values(doc.vertices)) if (v.group === id) out.add(v.id);
    } else if (doc.faces[id]) loopsOf(doc.faces[id]).forEach((l) => l.forEach((v) => out.add(v)));
    else if (doc.edges[id]) {
      out.add(doc.edges[id].a);
      out.add(doc.edges[id].b);
    } else if (doc.vertices[id]) out.add(id);
  }
  return out;
}

/**
 * Edges drawn while moving: every edge touching a moved vertex, at its new position.
 * Edges with one fixed end stretch — that is what will happen to the model.
 */
export function movePreviewSegments(doc: ModelDoc, vertices: ReadonlySet<EntityId>, offset: V3) {
  const at = (id: EntityId): Vec3 => (vertices.has(id) ? add(doc.vertices[id].p, offset) : doc.vertices[id].p);
  return Object.values(doc.edges)
    .filter((e) => vertices.has(e.a) || vertices.has(e.b))
    .map((e) => ({ from: at(e.a), to: at(e.b), stretched: !(vertices.has(e.a) && vertices.has(e.b)) }));
}

/**
 * Translate vertices. Geometry connected to them stretches, as in SketchUp.
 * Returns null for a zero move.
 */
export function moveCommand(doc: ModelDoc, vertices: ReadonlySet<EntityId>, offset: V3): Command | null {
  if (Math.hypot(...offset) < 1e-9 || vertices.size === 0) return null;
  const draft = createDraft(doc);
  for (const id of vertices) {
    const v = doc.vertices[id];
    if (v) draft.put("vertices", { ...v, p: add(v.p, offset) });
  }
  return draft.commit("移動");
}
