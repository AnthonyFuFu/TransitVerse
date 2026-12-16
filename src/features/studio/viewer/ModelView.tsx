"use client";

import { useEffect, useMemo } from "react";
import { Line } from "@react-three/drei";
import { BufferAttribute, BufferGeometry, Color, DoubleSide } from "three";
import { faceBoundEdges, loopPoints } from "../core/geometry";
import { contextOf, type EntityId, type Face, type ModelDoc, type Vec3 } from "../core/types";
import { useEditor } from "../store/editorStore";
import { buildEdgeBuffers, buildFaceGeometry } from "./buildGeometry";
import { studioColors } from "./colors";

function FaceMesh({
  doc,
  face,
  selected,
  hovered,
  dimmed,
}: {
  doc: ModelDoc;
  face: Face;
  selected: boolean;
  hovered: boolean;
  /** Outside the group being edited: drawn faint, for reference only. */
  dimmed: boolean;
}) {
  const outer = loopPoints(doc, face.loop);
  const holes = (face.holes ?? []).map((h) => loopPoints(doc, h));
  const key = JSON.stringify([outer, holes]);
  // Rebuild only when the face's vertex positions change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => buildFaceGeometry(outer, holes), [key]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Paint shows through hover (a soft glow) so you can see what you're about to change.
  const color = selected ? studioColors.faceSelected : (face.color ?? studioColors.face);

  return (
    <mesh geometry={geometry} userData={{ entity: "face", id: face.id }}>
      <meshStandardMaterial
        color={color}
        emissive={hovered && !selected ? "#ffffff" : "#000000"}
        emissiveIntensity={hovered && !selected ? 0.14 : 0}
        roughness={0.8}
        side={DoubleSide}
        transparent={dimmed}
        opacity={dimmed ? 0.25 : 1}
        depthWrite={!dimmed}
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
  dimmed: toRgb(studioColors.edgeDimmed),
};

type EdgesProps = { doc: ModelDoc; selection: Set<EntityId>; hover: EntityId | null; active: EntityId | null };

function Edges({ doc, selection, hover, active }: EdgesProps) {
  const { geometry, ids } = useMemo(() => {
    const bounding = faceBoundEdges(doc);
    const buffers = buildEdgeBuffers(doc, (id) => {
      const group = doc.edges[id].group;
      if (selection.has(id) || (group && selection.has(group))) return edgeRgb.selected;
      if (id === hover || (group && group === hover)) return edgeRgb.hover;
      if (active && contextOf(doc.edges[id]) !== active) return edgeRgb.dimmed;
      return bounding.has(id) ? edgeRgb.normal : edgeRgb.loose;
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(buffers.positions, 3));
    g.setAttribute("color", new BufferAttribute(buffers.colors, 3));
    g.computeBoundingSphere();
    return { geometry: g, ids: buffers.ids };
  }, [doc, selection, hover, active]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <lineSegments geometry={geometry} userData={{ entity: "edges", ids }} renderOrder={1}>
      <lineBasicMaterial vertexColors />
    </lineSegments>
  );
}

/** The 12 edges of a group's bounding box: dashed while editing it, solid when selected. */
function GroupBox({ doc, groupId, editing }: { doc: ModelDoc; groupId: EntityId; editing: boolean }) {
  const points = useMemo(() => {
    const ps = Object.values(doc.vertices).filter((v) => v.group === groupId).map((v) => v.p);
    if (!ps.length) return null;
    const pad = 0.04;
    const lo = [0, 1, 2].map((i) => Math.min(...ps.map((p) => p[i])) - pad);
    const hi = [0, 1, 2].map((i) => Math.max(...ps.map((p) => p[i])) + pad);
    const c = (x: number, y: number, z: number): Vec3 => [x ? hi[0] : lo[0], y ? hi[1] : lo[1], z ? hi[2] : lo[2]];
    const out: Vec3[] = [];
    for (const [a, b] of [
      [c(0, 0, 0), c(1, 0, 0)], [c(1, 0, 0), c(1, 0, 1)], [c(1, 0, 1), c(0, 0, 1)], [c(0, 0, 1), c(0, 0, 0)],
      [c(0, 1, 0), c(1, 1, 0)], [c(1, 1, 0), c(1, 1, 1)], [c(1, 1, 1), c(0, 1, 1)], [c(0, 1, 1), c(0, 1, 0)],
      [c(0, 0, 0), c(0, 1, 0)], [c(1, 0, 0), c(1, 1, 0)], [c(1, 0, 1), c(1, 1, 1)], [c(0, 0, 1), c(0, 1, 1)],
    ]) out.push(a, b);
    return out as [number, number, number][];
  }, [doc, groupId]);
  if (!points) return null;
  return (
    <Line
      points={points}
      segments
      color={editing ? studioColors.groupEditing : studioColors.edgeSelected}
      lineWidth={1.25}
      dashed={editing}
      dashSize={0.12}
      gapSize={0.08}
      transparent
      opacity={0.85}
    />
  );
}

/** Draws the document. Pure projection of state → scene; no editing logic lives here. */
export function ModelView() {
  const doc = useEditor((s) => s.doc);
  const hydrated = useEditor((s) => s.hydrated);
  const selectionList = useEditor((s) => s.selection);
  const hover = useEditor((s) => s.hover);
  const active = useEditor((s) => s.activeGroup);
  const selection = useMemo(() => new Set(selectionList), [selectionList]);

  // Don't flash the starter model while the saved one is still loading.
  if (!hydrated) return null;

  return (
    <group>
      {Object.values(doc.faces).map((face) => (
        <FaceMesh
          key={face.id}
          doc={doc}
          face={face}
          selected={selection.has(face.id)}
          hovered={hover === face.id || (!!face.group && hover === face.group)}
          dimmed={active !== null && contextOf(face) !== active}
        />
      ))}
      <Edges doc={doc} selection={selection} hover={hover} active={active} />
      {active && <GroupBox doc={doc} groupId={active} editing />}
      {selectionList
        .filter((id) => doc.groups[id])
        .map((id) => (
          <GroupBox key={id} doc={doc} groupId={id} editing={false} />
        ))}
    </group>
  );
}
