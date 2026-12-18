import type { Command } from "./commands";
import { createDraft, type Draft } from "./draft";
import { faceNormal, loopPoints, planeOf, pointInPolygon2D, toPlane2D } from "./geometry";
import { contextOf, emptyDoc, entityKinds, loopsOf, type EntityId, type Face, type Loop, type ModelDoc, type Vec3 } from "./types";
import { dot, same, sub } from "./vec";

let counter = 0;
/** Ids only need to be unique within a document; a random prefix keeps saved files mergeable. */
const session = Math.random().toString(36).slice(2, 6);
export function newId(prefix: "v" | "e" | "f" | "g"): EntityId {
  counter += 1;
  return `${prefix}_${session}${counter.toString(36)}`;
}

const edgeKey = (a: EntityId, b: EntityId) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const sameSet = (a: Loop, b: Loop) => a.length === b.length && a.every((id) => b.includes(id));

/** Only geometry in the draft's context may be reused, split or cut into. */
const inContext = (draft: Draft, entity: { group?: EntityId }) => contextOf(entity) === draft.context;

function findEdge(draft: Draft, a: EntityId, b: EntityId) {
  const key = edgeKey(a, b);
  return Object.values(draft.doc.edges).find((e) => edgeKey(e.a, e.b) === key && inContext(draft, e));
}

/* ---------------------------------------------------------------- vertices */

/** Where a tool wants a vertex: an existing vertex, a point on an existing edge, or free space. */
export type PointRef = { point: Vec3; vertexId?: EntityId; edgeId?: EntityId };

export function ensureVertex(draft: Draft, ref: PointRef): EntityId {
  const { doc } = draft;
  const refVertex = ref.vertexId ? doc.vertices[ref.vertexId] : undefined;
  if (refVertex && inContext(draft, refVertex)) return refVertex.id;
  const existing = Object.values(doc.vertices).find((v) => same(v.p, ref.point) && inContext(draft, v));
  if (existing) return existing.id;
  const edge = ref.edgeId ? doc.edges[ref.edgeId] : undefined;
  if (edge && inContext(draft, edge)) return splitEdge(draft, edge.id, ref.point);
  const id = newId("v");
  draft.put("vertices", { id, p: [...ref.point] });
  return id;
}

/**
 * Split an edge at a point, as SketchUp does when you draw onto a line:
 * the edge becomes two, and every face loop that ran along it gains the vertex.
 */
export function splitEdge(draft: Draft, edgeId: EntityId, point: Vec3): EntityId {
  const edge = draft.doc.edges[edgeId];
  const pa = draft.doc.vertices[edge.a].p;
  const pb = draft.doc.vertices[edge.b].p;
  if (same(point, pa)) return edge.a;
  if (same(point, pb)) return edge.b;

  const m = newId("v");
  draft.put("vertices", { id: m, p: [...point] });
  draft.remove("edges", edgeId);
  draft.put("edges", { id: newId("e"), a: edge.a, b: m });
  draft.put("edges", { id: newId("e"), a: m, b: edge.b });

  const insert = (loop: Loop): Loop => {
    const out: EntityId[] = [];
    loop.forEach((v, i) => {
      out.push(v);
      const next = loop[(i + 1) % loop.length];
      if (edgeKey(v, next) === edgeKey(edge.a, edge.b)) out.push(m);
    });
    return out;
  };
  for (const face of Object.values(draft.doc.faces)) {
    const touches = loopsOf(face).some((loop) => loop.length !== insert(loop).length);
    if (touches) {
      draft.put("faces", { ...face, loop: insert(face.loop), holes: face.holes?.map(insert) });
    }
  }
  return m;
}

/* ------------------------------------------------------------------- edges */

export function addEdge(draft: Draft, a: EntityId, b: EntityId): EntityId | null {
  if (a === b) return null;
  const existing = findEdge(draft, a, b);
  if (existing) return existing.id;
  const id = newId("e");
  draft.put("edges", { id, a, b });
  return id;
}

/* ------------------------------------------------------------------- faces */

/** A coplanar face whose interior fully contains the loop: the new face becomes its hole. */
function findHost(draft: Draft, points: Vec3[], normal: Vec3): Face | null {
  const { doc } = draft;
  for (const face of Object.values(doc.faces)) {
    if (!inContext(draft, face)) continue;
    const hostPts = loopPoints(doc, face.loop);
    const hn = faceNormal(doc, face);
    if (Math.abs(dot(hn, normal)) < 0.9999) continue;
    if (Math.abs(dot(sub(points[0], hostPts[0]), hn)) > 1e-4) continue;

    const origin = hostPts[0];
    const outer = toPlane2D(hostPts, origin, hn);
    const holes = (face.holes ?? []).map((h) => toPlane2D(loopPoints(doc, h), origin, hn));
    const inside = toPlane2D(points, origin, hn).every(
      (p) => pointInPolygon2D(p, outer) && !holes.some((h) => pointInPolygon2D(p, h)),
    );
    if (inside) return face;
  }
  return null;
}

/**
 * Create a face from a closed loop of vertices (edges must already exist).
 * Orients it to `preferredNormal`; if it lies inside an existing coplanar face,
 * it is cut out of that face as a hole and takes that face's orientation.
 */
export function addFace(draft: Draft, loop: Loop, preferredNormal?: Vec3): EntityId | null {
  const { doc } = draft;
  if (Object.values(doc.faces).some((f) => inContext(draft, f) && sameSet(f.loop, loop))) return null;
  const points = loopPoints(doc, loop);
  const normal = planeOf(points);
  if (!normal) return null;

  const host = findHost(draft, points, normal);
  const desired = host ? faceNormal(doc, host) : preferredNormal;
  const oriented = desired && dot(normal, desired) < 0 ? [...loop].reverse() : [...loop];

  const id = newId("f");
  // A shape drawn on a painted face keeps that face's paint.
  draft.put("faces", { id, loop: oriented, ...(host?.color ? { color: host.color } : {}) });
  if (host && !(host.holes ?? []).some((h) => sameSet(h, loop))) {
    draft.put("faces", { ...host, holes: [...(host.holes ?? []), oriented] });
  }
  return id;
}

/* ----------------------------------------------------------- whole commands */

/** A box standing on the ground, with shared vertices and edges. */
export function addBoxCommand(origin: Vec3, size: Vec3): Command {
  const draft = createDraft(emptyDoc);
  const [x, y, z] = origin;
  const [w, h, d] = size;
  const corners: Vec3[] = [
    [x, y, z],
    [x + w, y, z],
    [x + w, y, z + d],
    [x, y, z + d],
    [x, y + h, z],
    [x + w, y + h, z],
    [x + w, y + h, z + d],
    [x, y + h, z + d],
  ];
  const v = corners.map((p) => ensureVertex(draft, { point: p }));
  // Counter-clockwise seen from outside.
  const loops = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ];
  for (const loop of loops) {
    const ids = loop.map((i) => v[i]);
    ids.forEach((a, i) => addEdge(draft, a, ids[(i + 1) % ids.length]));
    draft.put("faces", { id: newId("f"), loop: ids });
  }
  return draft.commit("新增方塊");
}

/** Remove everything: a new, empty file that is still one undo away from the old one. */
export function clearCommand(doc: ModelDoc): Command {
  const draft = createDraft(doc);
  for (const kind of entityKinds) for (const id of Object.keys(doc[kind])) draft.remove(kind, id);
  return draft.commit("新檔案");
}

/**
 * Erase entities the way SketchUp does: erasing a face keeps its edges; erasing
 * an edge also erases every face it bounds. Holes left by erased faces stay open.
 * Vertices left unused are removed. Erasing a group erases everything in it.
 */
export function eraseCommand(doc: ModelDoc, ids: Iterable<EntityId>): Command {
  const draft = createDraft(doc);
  const edgeKeys = new Set<string>();
  const faceIds = new Set<EntityId>();

  const expanded = new Set<EntityId>();
  for (const id of ids) {
    if (doc.groups[id]) {
      draft.remove("groups", id);
      for (const e of Object.values(doc.edges)) if (e.group === id) expanded.add(e.id);
      for (const f of Object.values(doc.faces)) if (f.group === id) expanded.add(f.id);
    } else expanded.add(id);
  }

  for (const id of expanded) {
    const edge = doc.edges[id];
    if (edge) {
      edgeKeys.add(edgeKey(edge.a, edge.b));
      draft.remove("edges", id);
    } else if (doc.faces[id]) {
      faceIds.add(id);
    }
  }

  for (const face of Object.values(doc.faces)) {
    const onOuter = face.loop.some((a, i) => edgeKeys.has(edgeKey(a, face.loop[(i + 1) % face.loop.length])));
    if (onOuter) faceIds.add(face.id);
  }
  for (const face of Object.values(doc.faces)) {
    if (faceIds.has(face.id)) {
      draft.remove("faces", face.id);
      continue;
    }
    // A hole whose boundary edge was erased merges back into the face.
    const holes = face.holes?.filter(
      (h) => !h.some((a, i) => edgeKeys.has(edgeKey(a, h[(i + 1) % h.length]))),
    );
    if (holes && holes.length !== face.holes?.length) {
      draft.put("faces", { ...face, holes });
    }
  }

  const used = new Set<EntityId>();
  for (const e of Object.values(draft.doc.edges)) used.add(e.a).add(e.b);
  for (const f of Object.values(draft.doc.faces)) loopsOf(f).forEach((l) => l.forEach((v) => used.add(v)));
  for (const vertex of Object.values(doc.vertices)) {
    if (!used.has(vertex.id)) draft.remove("vertices", vertex.id);
  }

  return draft.commit("刪除");
}
