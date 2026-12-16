import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  LineBasicMaterial,
  LineSegments,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Scene,
} from "three";
import { loopPoints } from "../core/geometry";
import { materialName } from "../core/materials";
import type { Face, ModelDoc } from "../core/types";
import { buildFaceGeometry } from "../viewer/buildGeometry";

const EXPORT_DEFAULT_COLOR = "#c9d2e6";

function mergeFaces(doc: ModelDoc, faces: readonly Face[]): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const f of faces) {
    const g = buildFaceGeometry(
      loopPoints(doc, f.loop),
      (f.holes ?? []).map((h) => loopPoints(doc, h)),
    );
    const offset = positions.length / 3;
    positions.push(...(g.getAttribute("position").array as Float32Array));
    normals.push(...(g.getAttribute("normal").array as Float32Array));
    indices.push(...Array.from(g.getIndex()!.array, (i) => i + offset));
    g.dispose();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Build a clean export scene straight from the model data — not from the
 * on-screen scene, which also holds highlights, the grid and tool previews.
 * glTF is Y-up in metres, the same as the model, so no conversion is needed.
 */
export function buildExportScene(doc: ModelDoc): Scene {
  const scene = new Scene();
  scene.name = "TransitVerse model";

  // Each group becomes a named node; within it (and at top level) one mesh per
  // material keeps the file small and loads as one draw call per colour.
  const parents = new Map<string | null, Object3D>([[null, scene]]);
  for (const g of Object.values(doc.groups)) {
    const node = new Group();
    node.name = g.name;
    scene.add(node);
    parents.set(g.id, node);
  }
  const buckets = new Map<string, { group: string | null; color: string | null; faces: Face[] }>();
  for (const f of Object.values(doc.faces)) {
    const key = `${f.group ?? ""}|${f.color ?? ""}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.faces.push(f);
    else buckets.set(key, { group: f.group ?? null, color: f.color ?? null, faces: [f] });
  }
  for (const { group, color, faces } of buckets.values()) {
    const name = color ? materialName(color) : "預設";
    const mesh = new Mesh(
      mergeFaces(doc, faces),
      // Double-sided so open surfaces (e.g. an erased face) still show in other apps.
      new MeshStandardMaterial({ name, color: color ?? EXPORT_DEFAULT_COLOR, roughness: 0.8, side: DoubleSide }),
    );
    mesh.name = `faces · ${name}`;
    (parents.get(group) ?? scene).add(mesh);
  }

  const edges = Object.values(doc.edges);
  if (edges.length) {
    const positions = new Float32Array(edges.length * 6);
    edges.forEach((e, i) => positions.set([...doc.vertices[e.a].p, ...doc.vertices[e.b].p], i * 6));
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    const lines = new LineSegments(geometry, new LineBasicMaterial({ name: "edges", color: "#1b2340" }));
    lines.name = "edges";
    scene.add(lines);
  }
  return scene;
}

/** Export as binary glTF. The exporter is loaded on demand, only when you export. */
export async function exportGlb(doc: ModelDoc): Promise<ArrayBuffer> {
  const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
  const scene = buildExportScene(doc);
  const result = await new GLTFExporter().parseAsync(scene, { binary: true });
  scene.traverse((o) => {
    if (o instanceof Mesh || o instanceof LineSegments) {
      o.geometry.dispose();
      (o.material as { dispose(): void }).dispose();
    }
  });
  return result as ArrayBuffer;
}

export function downloadBlob(data: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
