"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import { DoubleSide, type Mesh } from "three";
import type { Vec3 } from "../core/types";
import { useEditor } from "../store/editorStore";
import type { Snap } from "../tools/inference";
import type { SegmentTone } from "../tools/preview";
import { buildFaceGeometry } from "./buildGeometry";
import { overlayColors } from "./colors";
import { worldPerPixel } from "./worldPerPixel";
import styles from "../ui/studio.module.css";

const toneColor: Record<SegmentTone, string> = {
  x: overlayColors.axisX,
  y: overlayColors.axisY,
  z: overlayColors.axisZ,
  free: overlayColors.free,
  shape: overlayColors.shape,
};

function snapColor(snap: Snap) {
  if (snap.kind === "axis" && snap.axis) return toneColor[snap.axis];
  if (snap.align?.length) return overlayColors.aligned;
  return overlayColors.snap[snap.kind];
}

/** Guide colour: the axis the dotted line runs along, or neutral if it's diagonal. */
function guideColor(from: Vec3, to: Vec3) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]].map(Math.abs);
  const len = Math.hypot(...d);
  if (len < 1e-9) return overlayColors.aligned;
  const axes: SegmentTone[] = ["x", "y", "z"];
  const i = d.findIndex((c) => c / len > 0.9999);
  return i >= 0 ? toneColor[axes[i]] : overlayColors.free;
}

/** Hollow ring on a reference point, constant size on screen, facing the camera. */
function RefMarker({ point }: { point: Vec3 }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ camera, size }) => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.quaternion.copy(camera.quaternion);
    mesh.scale.setScalar(worldPerPixel(camera, size.height, mesh.position) * 9);
  });
  return (
    <mesh ref={ref} position={point as [number, number, number]} renderOrder={10}>
      <ringGeometry args={[0.7, 1, 24]} />
      <meshBasicMaterial color={overlayColors.aligned} depthTest={false} transparent side={DoubleSide} />
    </mesh>
  );
}

/** Alignment guides: a dotted line from each reference point to the snapped point. */
function Guides({ snap }: { snap: Snap }) {
  return (
    <>
      {snap.align?.map(({ ref }, i) => (
        <group key={i}>
          <Line
            points={[ref as [number, number, number], snap.point as [number, number, number]]}
            color={guideColor(ref, snap.point)}
            lineWidth={1.25}
            dashed
            dashSize={0.08}
            gapSize={0.08}
            depthTest={false}
            transparent
            opacity={0.9}
            renderOrder={10}
          />
          <RefMarker point={ref} />
        </group>
      ))}
    </>
  );
}

/** A dot that stays the same size on screen however far away it is. */
function SnapMarker({ snap }: { snap: Snap }) {
  const ref = useRef<Mesh>(null);
  const big = snap.kind === "endpoint" || snap.kind === "midpoint";
  useFrame(({ camera, size }) => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.scale.setScalar(worldPerPixel(camera, size.height, mesh.position) * (big ? 11 : 7.5));
  });
  return (
    <mesh ref={ref} position={snap.point as [number, number, number]} renderOrder={10}>
      <sphereGeometry args={[1, 16, 12]} />
      <meshBasicMaterial color={snapColor(snap)} depthTest={false} transparent />
    </mesh>
  );
}

function PolygonFill({ points }: { points: Vec3[] }) {
  const key = JSON.stringify(points);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => buildFaceGeometry(points), [key]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} renderOrder={9}>
      <meshBasicMaterial
        color={overlayColors.shape}
        transparent
        opacity={0.16}
        depthWrite={false}
        side={DoubleSide}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  );
}

/** Draws the active tool's preview. Not part of the model and never hit-tested. */
export function ToolOverlay() {
  const preview = useEditor((s) => s.preview);
  if (!preview) return null;
  const hasArea =
    preview.polygon &&
    preview.polygon.length >= 3 &&
    new Set(preview.polygon.map((p) => p.map((n) => n.toFixed(5)).join())).size >= 3;

  return (
    <group>
      {hasArea && <PolygonFill points={preview.polygon!} />}
      {preview.segments?.map((s, i) => (
        <Line
          key={i}
          points={[s.from as [number, number, number], s.to as [number, number, number]]}
          color={toneColor[s.tone]}
          lineWidth={2}
          dashed={s.dashed}
          dashSize={0.15}
          gapSize={0.1}
          depthTest={false}
          renderOrder={10}
        />
      ))}
      {preview.snap && <Guides snap={preview.snap} />}
      {preview.snap && <SnapMarker snap={preview.snap} />}
      {preview.dimension && (
        // Pinned to the measured segment's midpoint; follows the camera as you orbit.
        <Html position={preview.dimension.at as [number, number, number]} center zIndexRange={[6, 0]}>
          <div className={styles.dimension} aria-hidden>
            <strong>{preview.dimension.text}</strong>
            {preview.dimension.detail && <span>{preview.dimension.detail}</span>}
          </div>
        </Html>
      )}
    </group>
  );
}
