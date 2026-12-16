/**
 * The model is plain data. Nothing here knows about React or three.js scene objects,
 * so it can be saved, diffed, undone and exported without touching the viewer.
 *
 * Topology is deliberately SketchUp-like: vertices, edges that join two vertices,
 * and faces bounded by a closed loop of vertices. Edges may exist without faces.
 * Units: metres. Y is up; the ground is the XZ plane.
 */
export type Vec3 = readonly [number, number, number];

export type EntityId = string;

export type Vertex = { id: EntityId; p: Vec3 };
export type Edge = { id: EntityId; a: EntityId; b: EntityId };
export type Loop = readonly EntityId[];
/**
 * `loop` lists vertex ids counter-clockwise when seen from the front side.
 * `holes` are inner loops cut out of the face (e.g. a rectangle drawn on it).
 */
export type Face = { id: EntityId; loop: Loop; holes?: readonly Loop[] };

export type ModelDoc = {
  vertices: Readonly<Record<EntityId, Vertex>>;
  edges: Readonly<Record<EntityId, Edge>>;
  faces: Readonly<Record<EntityId, Face>>;
};

export type EntityKind = keyof ModelDoc;
export type Entity = Vertex | Edge | Face;

export const emptyDoc: ModelDoc = { vertices: {}, edges: {}, faces: {} };

export function kindOf(doc: ModelDoc, id: EntityId): EntityKind | null {
  if (id in doc.faces) return "faces";
  if (id in doc.edges) return "edges";
  if (id in doc.vertices) return "vertices";
  return null;
}

/** All loops of a face: outer first, then holes. */
export function loopsOf(face: Face): Loop[] {
  return [face.loop, ...(face.holes ?? [])];
}
