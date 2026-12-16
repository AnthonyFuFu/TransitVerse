import type { Entity, EntityId, EntityKind, ModelDoc } from "./types";

/**
 * Command pattern, in its simplest durable form: every edit is a list of entity
 * changes recording the value before and after. Applying runs `after`, reverting
 * runs `before`, so undo/redo works for every tool without per-tool undo code.
 * `null` means "does not exist" (before = null → created, after = null → deleted).
 */
export type Change = {
  kind: EntityKind;
  id: EntityId;
  before: Entity | null;
  after: Entity | null;
};

export type Command = {
  label: string;
  changes: readonly Change[];
};

function write(doc: ModelDoc, changes: readonly Change[], side: "before" | "after"): ModelDoc {
  const next = {
    vertices: { ...doc.vertices },
    edges: { ...doc.edges },
    faces: { ...doc.faces },
  } as { [K in EntityKind]: Record<EntityId, Entity> };

  for (const change of changes) {
    const value = change[side];
    if (value) next[change.kind][change.id] = value;
    else delete next[change.kind][change.id];
  }
  return next as ModelDoc;
}

export function applyCommand(doc: ModelDoc, command: Command): ModelDoc {
  return write(doc, command.changes, "after");
}

export function revertCommand(doc: ModelDoc, command: Command): ModelDoc {
  // Reverse order so dependent changes unwind cleanly.
  return write(doc, [...command.changes].reverse(), "before");
}

/** Small helpers for building commands. */
export const created = (kind: EntityKind, entity: Entity): Change => ({
  kind,
  id: entity.id,
  before: null,
  after: entity,
});

export const removed = (kind: EntityKind, entity: Entity): Change => ({
  kind,
  id: entity.id,
  before: entity,
  after: null,
});
