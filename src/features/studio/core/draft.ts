import type { Change, Command } from "./commands";
import { entityKinds, type Entity, type EntityId, type EntityKind, type ModelDoc } from "./types";

/**
 * A scratch copy of the document that records what changed. Operations read and
 * write the draft freely — even touching one entity several times — and `commit`
 * folds that into one Command with a single before/after per entity.
 */
export type Draft = {
  readonly doc: ModelDoc;
  /** The group being edited (null = top level). New geometry is created in it. */
  readonly context: EntityId | null;
  put: (kind: EntityKind, entity: Entity) => void;
  remove: (kind: EntityKind, id: EntityId) => void;
  commit: (label: string) => Command;
};

export function createDraft(base: ModelDoc, context: EntityId | null = null): Draft {
  const work = Object.fromEntries(entityKinds.map((k) => [k, { ...base[k] }])) as {
    [K in EntityKind]: Record<EntityId, Entity>;
  };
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
    context,
    put: (kind, entity) => {
      // Geometry created while editing a group belongs to that group.
      const isNew = !(entity.id in base[kind]);
      if (context && isNew && kind !== "groups" && !("group" in entity)) {
        entity = { ...entity, group: context } as Entity;
      }
      record(kind, entity.id, entity);
    },
    remove: (kind, id) => record(kind, id, null),
    commit: (label) => ({
      label,
      changes: [...touched.values()].filter((c) => c.before !== c.after),
    }),
  };
}
