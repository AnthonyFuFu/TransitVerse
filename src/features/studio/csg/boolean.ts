import { BufferAttribute, BufferGeometry } from "three";
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from "three-bvh-csg";
import type { Command } from "../core/commands";
import { createDraft } from "../core/draft";
import { loopPoints } from "../core/geometry";
import { groupMembers } from "../core/groups";
import { newId } from "../core/operations";
import { loopsOf, type EntityId, type ModelDoc, type Vec3 } from "../core/types";
import { buildFaceGeometry } from "../viewer/buildGeometry";
import { meshToFaces, type SoupTriangle } from "./meshToFaces";

/**
 * Solid booleans on groups (union / subtract / intersect) with three-bvh-csg.
 * This module is heavy and is only loaded when you run a boolean.
 */
export type BooleanOp = "union" | "subtract" | "intersect";
export const booleanLabels: Record<BooleanOp, string> = { union: "聯集", subtract: "減去", intersect: "交集" };

const edgeKey = (a: EntityId, b: EntityId) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** A solid: every edge is shared by exactly two face sides. */
export function isClosedGroup(doc: ModelDoc, groupId: EntityId): boolean {
  const uses = new Map<string, number>();
  const { faces } = groupMembers(doc, groupId);
  if (faces.length < 4) return false;
  for (const f of faces) {
    for (const loop of loopsOf(f)) {
      loop.forEach((a, i) => {
        const key = edgeKey(a, loop[(i + 1) % loop.length]);
        uses.set(key, (uses.get(key) ?? 0) + 1);
      });
    }
  }
  return [...uses.values()].every((n) => n === 2);
}

// Colours ride along as a vertex attribute; (-1, 0, 0) means "default material".
const encode = (color: string | undefined): [number, number, number] =>
  color ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255) as [number, number, number] : [-1, 0, 0];
const decode = (r: number, g: number, b: number): string | null =>
  r < -0.5 ? null : `#${[r, g, b].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0")).join("")}`;

/** A group's faces as one triangle mesh, wound outward (CSG needs to know inside from outside). */
function groupBrush(doc: ModelDoc, groupId: EntityId): Brush | null {
  const positions: number[] = [];
  const colors: number[] = [];
  for (const f of groupMembers(doc, groupId).faces) {
    const g = buildFaceGeometry(
      loopPoints(doc, f.loop),
      (f.holes ?? []).map((h) => loopPoints(doc, h)),
    );
    const pos = g.getAttribute("position");
    const idx = g.getIndex()!;
    const c = encode(f.color);
    for (let i = 0; i < idx.count; i++) {
      const v = idx.getX(i);
      positions.push(pos.getX(v), pos.getY(v), pos.getZ(v));
      colors.push(...c);
    }
    g.dispose();
  }
  // Signed volume tells us whether the faces point out of the solid or into it.
  let volume = 0;
  for (let i = 0; i < positions.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = positions.slice(i, i + 9);
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  if (Math.abs(volume) < 1e-9) return null;
  if (volume < 0) {
    for (let i = 0; i < positions.length; i += 9) {
      for (let k = 0; k < 3; k++) [positions[i + 3 + k], positions[i + 6 + k]] = [positions[i + 6 + k], positions[i + 3 + k]];
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
  const brush = new Brush(geometry);
  brush.updateMatrixWorld();
  return brush;
}

function soupOf(geometry: BufferGeometry): SoupTriangle[] {
  const pos = geometry.getAttribute("position");
  const col = geometry.getAttribute("color");
  const index = geometry.getIndex();
  const count = Math.min(Number.isFinite(geometry.drawRange.count) ? geometry.drawRange.count : Infinity, index ? index.count : pos.count);
  const at = (i: number) => (index ? index.getX(i) : i);
  const p = (v: number): Vec3 => [pos.getX(v), pos.getY(v), pos.getZ(v)];
  const out: SoupTriangle[] = [];
  for (let i = 0; i + 2 < count; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    out.push({ a: p(a), b: p(b), c: p(c), color: decode(col.getX(a), col.getY(a), col.getZ(a)) });
  }
  return out;
}

export type BooleanResult = { command: Command; groupId: EntityId } | { error: string };

/** `a` is the first selected group: subtract means a − b. Both groups are replaced by the result. */
export function booleanCommand(doc: ModelDoc, a: EntityId, b: EntityId, op: BooleanOp): BooleanResult {
  if (!doc.groups[a] || !doc.groups[b]) return { error: "請選取兩個群組" };
  for (const id of [a, b]) {
    if (!isClosedGroup(doc, id)) return { error: `「${doc.groups[id].name}」不是封閉的實體，無法做布林運算` };
  }
  const brushA = groupBrush(doc, a);
  const brushB = groupBrush(doc, b);
  if (!brushA || !brushB) return { error: "群組沒有體積，無法做布林運算" };

  const evaluator = new Evaluator();
  evaluator.attributes = ["position", "color"];
  evaluator.useGroups = false;
  const operation = op === "union" ? ADDITION : op === "subtract" ? SUBTRACTION : INTERSECTION;
  const result = evaluator.evaluate(brushA, brushB, operation);
  const soup = soupOf(result.geometry);
  [brushA, brushB, result].forEach((m) => m.geometry.dispose());

  const { points, faces } = meshToFaces(soup);
  if (!faces.length) return { error: "結果是空的：兩個群組沒有重疊" };

  const draft = createDraft(doc);
  for (const id of [a, b]) {
    const m = groupMembers(doc, id);
    m.faces.forEach((f) => draft.remove("faces", f.id));
    m.edges.forEach((e) => draft.remove("edges", e.id));
    m.vertices.forEach((v) => draft.remove("vertices", v.id));
    draft.remove("groups", id);
  }
  const groupId = newId("g");
  draft.put("groups", { id: groupId, name: doc.groups[a].name });
  const ids = new Map<number, EntityId>();
  const vertex = (i: number) => {
    let id = ids.get(i);
    if (!id) {
      id = newId("v");
      ids.set(i, id);
      draft.put("vertices", { id, p: points[i], group: groupId });
    }
    return id;
  };
  const edges = new Set<string>();
  for (const f of faces) {
    const loop = f.loop.map(vertex);
    const holes = f.holes.map((h) => h.map(vertex));
    for (const l of [loop, ...holes]) {
      l.forEach((x, i) => {
        const y = l[(i + 1) % l.length];
        if (edges.has(edgeKey(x, y))) return;
        edges.add(edgeKey(x, y));
        draft.put("edges", { id: newId("e"), a: x, b: y, group: groupId });
      });
    }
    draft.put("faces", {
      id: newId("f"),
      loop,
      ...(holes.length ? { holes } : {}),
      ...(f.color ? { color: f.color } : {}),
      group: groupId,
    });
  }
  return { command: draft.commit(booleanLabels[op]), groupId };
}
