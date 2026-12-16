import type { Change, Command } from "./commands";
import type { Entity, EntityId, EntityKind, ModelDoc } from "./types";

/**
 * A scratch copy of the document that records what changed. Operations read and
 * write the draft freely — even touching one entity several times — and `commit`
 * folds that into one Command with a single before/after per entity.
 */
export type Draft = {
  readonly doc: ModelDoc;
  put: (kind: EntityKind, entity: Entity) => void;
  remove: (kind: EntityKind, id: EntityId) => void;
  commit: (label: string) => Command;
};

export function createDraft(base: ModelDoc): Draft {
  const work = {
    vertices: { ...base.vertices },
    edges: { ...base.edges },
    faces: { ...base.faces },
  } as { [K in EntityKind]: Record<EntityId, Entity> };
  const touched = new Map<string, Change>();

  function record(kind: EntityKind, id: EntityId, after: Entity | null) {
    const key = `${kind}:${id}`;
    const before = touched.has(key) ? touched.get(key)!.before : (base[kind][id] ?? null);
    touched.set(key, { kind, id, before, after });
    if (after) work[kind][id] = after;
    else delete work[kind][id];
  }

  return {
    doc: work as unknown as ModelDoc,
    put: (kind, entity) => record(kind, entity.id, entity),
    remove: (kind, id) => record(kind, id, null),
    commit: (label) => ({
      label,
      changes: [...touched.values()].filter((c) => c.before !== c.after),
    }),
  };
}
