import type { Command } from "./commands";
import { createDraft, type Draft } from "./draft";
import { faceNormal, loopPoints } from "./geometry";
import { addEdge, ensureVertex, newId } from "./operations";
import { loopsOf, type EntityId, type Face, type Loop, type ModelDoc, type Vec3 } from "./types";
import { add, dot, scale, type V3 } from "./vec";

/*
 * Push/Pull, SketchUp-style, in two modes:
 *
 *  move     Every outer edge of the face borders a face perpendicular to it (the top
 *           of a box). The face just slides along its normal; neighbours share its
 *           vertices, so they stretch with it.
 *
 *  extrude  Otherwise a prism grows from the face: a cap at the new position plus a
 *           wall per edge (outer loop and holes).
 *             – A free face (no neighbours, e.g. a rectangle on the ground) stays as
 *               the base, so the result is a closed solid.
 *             – A face that shares edges (e.g. one cut into another face) is replaced
 *               by the cap: pushing in makes a pocket, pulling out makes a boss.
 */
export type PushPullMode = "move" | "extrude";

const edgeKey = (a: EntityId, b: EntityId) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function loopEdges(loop: Loop): [EntityId, EntityId][] {
  return loop.map((a, i) => [a, loop[(i + 1) % loop.length]]);
}

/** Faces other than `face` that use the edge a–b in any of their loops. */
function neighbours(doc: ModelDoc, face: Face, a: EntityId, b: EntityId): Face[] {
  const key = edgeKey(a, b);
  return Object.values(doc.faces).filter(
    (f) => f.id !== face.id && loopsOf(f).some((l) => loopEdges(l).some(([p, q]) => edgeKey(p, q) === key)),
  );
}

export function pushPullMode(doc: ModelDoc, faceId: EntityId): PushPullMode {
  const face = doc.faces[faceId];
  const n = faceNormal(doc, face);
  const allPerpendicular = loopEdges(face.loop).every(([a, b]) => {
    const ns = neighbours(doc, face, a, b);
    return ns.length > 0 && ns.every((g) => Math.abs(dot(faceNormal(doc, g), n)) < 1e-4);
  });
  return allPerpendicular ? "move" : "extrude";
}

function isFree(doc: ModelDoc, face: Face) {
  return loopsOf(face).every((loop) => loopEdges(loop).every(([a, b]) => neighbours(doc, face, a, b).length === 0));
}

/** The cap outline at distance d, for previews. */
export function pushPullPreview(doc: ModelDoc, faceId: EntityId, d: number) {
  const face = doc.faces[faceId];
  const offset = scale(faceNormal(doc, face), d);
  return loopsOf(face).map((loop) => {
    const base = loopPoints(doc, loop);
    return { base, cap: base.map((p) => add(p, offset)) };
  });
}

function translateFace(draft: Draft, face: Face, offset: V3) {
  const moved = new Set<EntityId>();
  for (const loop of loopsOf(face)) {
    for (const id of loop) {
      if (moved.has(id)) continue;
      moved.add(id);
      const v = draft.doc.vertices[id];
      draft.put("vertices", { ...v, p: add(v.p, offset) });
    }
  }
}

function extrude(draft: Draft, face: Face, offset: V3, d: number) {
  const doc = draft.doc;
  const free = isFree(doc, face);

  const lifted = new Map<EntityId, EntityId>();
  const lift = (id: EntityId) => {
    if (!lifted.has(id)) {
      lifted.set(id, ensureVertex(draft, { point: add(doc.vertices[id].p, offset) as Vec3 }));
    }
    return lifted.get(id)!;
  };

  const capLoop = face.loop.map(lift);
  const capHoles = (face.holes ?? []).map((h) => h.map(lift));

  // A free face pulled "backwards" (d < 0) is a solid on its back side: flip so
  // every new face still points out of the solid.
  const flip = free && d < 0;
  const orient = (loop: EntityId[]) => (flip ? [...loop].reverse() : loop);

  // Walls: for a CCW loop, quad [a, b, b', a'] faces outward when pulling (d > 0)
  // and into the pocket when pushing (d < 0) — exactly the visible side.
  // Hole loops run the other way round the material, so they're reversed.
  // New walls and the cap carry the pushed face's paint.
  const paint = face.color ? { color: face.color } : {};
  const wallLoops = [face.loop, ...(face.holes ?? []).map((h) => [...h].reverse())];
  for (const loop of wallLoops) {
    for (const [a, b] of loopEdges(loop)) {
      const quad = orient([a, b, lift(b), lift(a)]);
      quad.forEach((p, i) => addEdge(draft, p, quad[(i + 1) % 4]));
      draft.put("faces", { id: newId("f"), loop: quad, ...paint });
    }
  }

  const cap: Face = {
    id: newId("f"),
    loop: orient(capLoop),
    ...(capHoles.length ? { holes: capHoles.map(orient) } : {}),
    ...paint,
  };
  loopsOf(cap).forEach((l) => loopEdges(l).forEach(([a, b]) => addEdge(draft, a, b)));
  draft.put("faces", cap);

  if (free) {
    // The original face becomes the base, facing away from the solid.
    if (!flip) {
      draft.put("faces", {
        ...face,
        loop: [...face.loop].reverse(),
        holes: face.holes?.map((h) => [...h].reverse()),
      });
    }
  } else {
    draft.remove("faces", face.id);
  }
  return cap.id;
}

/** Returns the command and the id of the face now at the pushed/pulled position. */
export function pushPullCommand(doc: ModelDoc, faceId: EntityId, d: number): { command: Command; faceId: EntityId } | null {
  const face = doc.faces[faceId];
  if (!face || Math.abs(d) < 1e-6) return null;
  const offset = scale(faceNormal(doc, face), d);
  // New walls and cap are created in the face's own group (or at top level).
  const draft = createDraft(doc, face.group ?? null);
  if (pushPullMode(doc, faceId) === "move") {
    translateFace(draft, face, offset);
    return { command: draft.commit("推拉"), faceId };
  }
  const capId = extrude(draft, face, offset, d);
  return { command: draft.commit("推拉"), faceId: capId };
}
