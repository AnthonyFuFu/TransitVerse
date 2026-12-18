import type { Command } from "./commands";
import { createDraft } from "./draft";
import { newId } from "./operations";
import { contextOf, loopsOf, type EntityId, type Loop, type ModelDoc } from "./types";

const edgeKey = (a: EntityId, b: EntityId) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const loopKeys = (loop: Loop) => loop.map((a, i) => edgeKey(a, loop[(i + 1) % loop.length]));

/** Everything that belongs to a group. */
export function groupMembers(doc: ModelDoc, groupId: EntityId) {
  return {
    vertices: Object.values(doc.vertices).filter((v) => v.group === groupId),
    edges: Object.values(doc.edges).filter((e) => e.group === groupId),
    faces: Object.values(doc.faces).filter((f) => f.group === groupId),
  };
}

function nextGroupName(doc: ModelDoc) {
  const used = new Set(Object.values(doc.groups).map((g) => g.name));
  let n = 1;
  while (used.has(`群組 ${n}`)) n += 1;
  return `群組 ${n}`;
}

/**
 * Make a group from selected faces and edges in one context. Faces bring their
 * boundary edges along. Wherever the selection shares a vertex or an edge with
 * geometry that stays outside, the group gets its own copy — so afterwards the
 * group and the rest of the model no longer pull on each other.
 * Groups don't nest: group ids in the selection are ignored.
 */
export function makeGroupCommand(
  doc: ModelDoc,
  ids: readonly EntityId[],
  context: EntityId | null,
): { command: Command; groupId: EntityId } | null {
  const faces = ids.map((id) => doc.faces[id]).filter((f) => f && contextOf(f) === context);
  const faceIds = new Set(faces.map((f) => f.id));
  const boundKeys = new Set(faces.flatMap((f) => loopsOf(f).flatMap(loopKeys)));

  const edges = Object.values(doc.edges).filter(
    (e) => contextOf(e) === context && (ids.includes(e.id) || boundKeys.has(edgeKey(e.a, e.b))),
  );
  if (!faces.length && !edges.length) return null;
  const edgeIds = new Set(edges.map((e) => e.id));

  const vertexIds = new Set<EntityId>();
  edges.forEach((e) => vertexIds.add(e.a).add(e.b));
  faces.forEach((f) => loopsOf(f).forEach((l) => l.forEach((v) => vertexIds.add(v))));

  // What stays outside, and which vertices / edges it still needs.
  const outsideFaces = Object.values(doc.faces).filter((f) => contextOf(f) === context && !faceIds.has(f.id));
  const outsideEdges = Object.values(doc.edges).filter((e) => contextOf(e) === context && !edgeIds.has(e.id));
  const sharedVertices = new Set<EntityId>();
  outsideEdges.forEach((e) => [e.a, e.b].forEach((v) => vertexIds.has(v) && sharedVertices.add(v)));
  outsideFaces.forEach((f) => loopsOf(f).forEach((l) => l.forEach((v) => vertexIds.has(v) && sharedVertices.add(v))));
  const outsideKeys = new Set(outsideFaces.flatMap((f) => loopsOf(f).flatMap(loopKeys)));

  const groupId = newId("g");
  const draft = createDraft(doc, context);
  draft.put("groups", { id: groupId, name: nextGroupName(doc) });

  const map = new Map<EntityId, EntityId>();
  for (const id of vertexIds) {
    const v = doc.vertices[id];
    if (sharedVertices.has(id)) {
      const copy = newId("v");
      map.set(id, copy);
      draft.put("vertices", { id: copy, p: v.p, group: groupId });
    } else {
      map.set(id, id);
      draft.put("vertices", { ...v, group: groupId });
    }
  }
  const remap = (loop: Loop) => loop.map((v) => map.get(v)!);
  for (const e of edges) {
    const moved = { a: map.get(e.a)!, b: map.get(e.b)!, group: groupId };
    if (outsideKeys.has(edgeKey(e.a, e.b))) draft.put("edges", { id: newId("e"), ...moved });
    else draft.put("edges", { ...e, ...moved });
  }
  for (const f of faces) {
    draft.put("faces", { ...f, loop: remap(f.loop), holes: f.holes?.map(remap), group: groupId });
  }
  return { command: draft.commit("建立群組"), groupId };
}

/**
 * Dissolve groups: their geometry goes back to the top level, still as separate
 * pieces. Groups never share geometry, so one draft dissolves any number of them.
 * Ids that aren't groups are ignored; null when none are.
 */
export function explodeGroupsCommand(doc: ModelDoc, ids: Iterable<EntityId>): Command | null {
  const groupIds = [...ids].filter((id) => doc.groups[id]);
  if (!groupIds.length) return null;
  const draft = createDraft(doc);
  const strip = <T extends { group?: EntityId }>({ group: _g, ...rest }: T) => (void _g, rest);
  for (const groupId of groupIds) {
    draft.remove("groups", groupId);
    const { vertices, edges, faces } = groupMembers(doc, groupId);
    vertices.forEach((v) => draft.put("vertices", strip(v)));
    edges.forEach((e) => draft.put("edges", strip(e)));
    faces.forEach((f) => draft.put("faces", strip(f)));
  }
  return draft.commit("解散群組");
}
