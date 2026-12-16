"use client";

import { useEffect, useMemo } from "react";
import { BufferAttribute, BufferGeometry, Color, DoubleSide } from "three";
import { faceBoundEdges, loopPoints } from "../core/geometry";
import type { EntityId, Face, ModelDoc } from "../core/types";
import { useEditor } from "../store/editorStore";
import { buildEdgeBuffers, buildFaceGeometry } from "./buildGeometry";
import { studioColors } from "./colors";

function FaceMesh({
  doc,
  face,
  selected,
  hovered,
}: {
  doc: ModelDoc;
  face: Face;
  selected: boolean;
  hovered: boolean;
}) {
  const outer = loopPoints(doc, face.loop);
  const holes = (face.holes ?? []).map((h) => loopPoints(doc, h));
  const key = JSON.stringify([outer, holes]);
  // Rebuild only when the face's vertex positions change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => buildFaceGeometry(outer, holes), [key]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const color = selected ? studioColors.faceSelected : hovered ? studioColors.faceHover : studioColors.face;

  return (
    <mesh geometry={geometry} userData={{ entity: "face", id: face.id }}>
      <meshStandardMaterial
        color={color}
        roughness={0.8}
        side={DoubleSide}
        // Push faces back slightly so their edges draw cleanly on top.
        polygonOffset
        polygonOffsetFactor={1}
        polygonOffsetUnits={1}
      />
    </mesh>
  );
}

const toRgb = (hex: string) => {
  const c = new Color(hex);
  return [c.r, c.g, c.b] as const;
};
const edgeRgb = {
  normal: toRgb(studioColors.edge),
  loose: toRgb(studioColors.edgeLoose),
  hover: toRgb(studioColors.edgeHover),
  selected: toRgb(studioColors.edgeSelected),
};

function Edges({ doc, selection, hover }: { doc: ModelDoc; selection: Set<EntityId>; hover: EntityId | null }) {
  const { geometry, ids } = useMemo(() => {
    const bounding = faceBoundEdges(doc);
    const buffers = buildEdgeBuffers(doc, (id) =>
      selection.has(id)
        ? edgeRgb.selected
        : id === hover
          ? edgeRgb.hover
          : bounding.has(id)
            ? edgeRgb.normal
            : edgeRgb.loose,
    );
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(buffers.positions, 3));
    g.setAttribute("color", new BufferAttribute(buffers.colors, 3));
    g.computeBoundingSphere();
    return { geometry: g, ids: buffers.ids };
  }, [doc, selection, hover]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <lineSegments geometry={geometry} userData={{ entity: "edges", ids }} renderOrder={1}>
      <lineBasicMaterial vertexColors />
    </lineSegments>
  );
}

/** Draws the document. Pure projection of state → scene; no editing logic lives here. */
export function ModelView() {
  const doc = useEditor((s) => s.doc);
  const selectionList = useEditor((s) => s.selection);
  const hover = useEditor((s) => s.hover);
  const selection = useMemo(() => new Set(selectionList), [selectionList]);

  return (
    <group>
      {Object.values(doc.faces).map((face) => (
        <FaceMesh
          key={face.id}
          doc={doc}
          face={face}
          selected={selection.has(face.id)}
          hovered={hover === face.id}
        />
      ))}
      <Edges doc={doc} selection={selection} hover={hover} />
    </group>
  );
}
