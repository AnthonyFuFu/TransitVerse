import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";
import { polygonNormal, toPlane2D } from "../core/geometry";
import type { EntityId, ModelDoc, Vec3 } from "../core/types";
import { cross, dot, sub } from "../core/vec";

/** Triangulated, flat-shaded geometry for one planar face, with optional holes. */
export function buildFaceGeometry(outer: readonly Vec3[], holes: readonly (readonly Vec3[])[] = []): BufferGeometry {
  const normal = polygonNormal(outer);
  const origin = outer[0];
  const to2D = (pts: readonly Vec3[]) => toPlane2D(pts, origin, normal).map(([x, y]) => new Vector2(x, y));
  const all = [...outer, ...holes.flat()];

  // Earcut doesn't promise a winding, so orient each triangle to the face normal.
  const triangles = ShapeUtils.triangulateShape(to2D(outer), holes.map(to2D)).map(([a, b, c]) => {
    const facing = dot(cross(sub(all[b], all[a]), sub(all[c], all[a])), normal);
    return facing >= 0 ? [a, b, c] : [a, c, b];
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(all.flatMap((p) => [p[0], p[1], p[2]]), 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(all.flatMap(() => normal), 3));
  geometry.setIndex(triangles.flat());
  geometry.computeBoundingSphere();
  return geometry;
}

/** All edges as one line-segment buffer; `ids[i]` is the edge drawn by segment i. */
export function buildEdgeBuffers(
  doc: ModelDoc,
  colorOf: (id: EntityId) => readonly [number, number, number],
) {
  const edges = Object.values(doc.edges);
  const positions = new Float32Array(edges.length * 6);
  const colors = new Float32Array(edges.length * 6);
  edges.forEach((edge, i) => {
    const a = doc.vertices[edge.a].p;
    const b = doc.vertices[edge.b].p;
    positions.set([...a, ...b], i * 6);
    const c = colorOf(edge.id);
    colors.set([...c, ...c], i * 6);
  });
  return { positions, colors, ids: edges.map((e) => e.id) };
}
