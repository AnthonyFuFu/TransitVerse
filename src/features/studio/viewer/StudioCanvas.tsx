"use client";

import { GizmoHelper, GizmoViewport, Grid } from "@react-three/drei";
import { SceneCanvas } from "@/shared/three/SceneCanvas";
import { palette } from "@/shared/three/palette";
import { useEditor } from "../store/editorStore";
import { toolById } from "../tools/registry";
import { overlayColors, studioColors } from "./colors";
import { InputRouter } from "./InputRouter";
import { ModelView } from "./ModelView";
import { StudioCamera } from "./StudioCamera";
import { ToolOverlay } from "./ToolOverlay";

/** Axis lines through the origin, coloured like the gizmo (red X, green Y hidden, blue Z). */
function Axes() {
  return (
    <group position={[0, 0.002, 0]}>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[new Float32Array([-200, 0, 0, 200, 0, 0]), 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={overlayColors.axisX} transparent opacity={0.7} />
      </lineSegments>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[new Float32Array([0, 0, -200, 0, 0, 200]), 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={overlayColors.axisZ} transparent opacity={0.6} />
      </lineSegments>
    </group>
  );
}

export default function StudioCanvas() {
  return (
    <SceneCanvas
      camera={{ position: [7, 6, 9], fov: 40, near: 0.1, far: 1500 }}
      shadows={false}
      // Editors only need to redraw when something changes.
      frameloop="demand"
      onPointerMissed={(e) => {
        const editor = useEditor.getState();
        toolById[editor.tool].onClick?.(
          { hit: { kind: "none" }, pick: null, shift: e.shiftKey, mod: e.metaKey || e.ctrlKey, alt: e.altKey },
          editor,
        );
      }}
    >
      <hemisphereLight args={[palette.sky, palette.fogDark, 2]} />
      <directionalLight position={[6, 10, 4]} intensity={1.6} color="#ffe2c2" />
      <directionalLight position={[-6, 4, -8]} intensity={0.5} color={palette.sky} />

      <Grid
        // 2 cm below y=0: faces on the ground (with polygonOffset) must never z-fight it.
        position={[0, -0.02, 0]}
        infiniteGrid
        cellSize={0.5}
        cellThickness={0.6}
        cellColor={studioColors.gridCell}
        sectionSize={5}
        sectionThickness={1}
        sectionColor={studioColors.gridSection}
        fadeDistance={80}
        fadeStrength={1.5}
      />
      <Axes />

      <InputRouter>
        <ModelView />
      </InputRouter>
      <ToolOverlay />

      <StudioCamera />
      <GizmoHelper alignment="bottom-right" margin={[72, 120]}>
        <GizmoViewport axisColors={[overlayColors.axisX, overlayColors.axisY, overlayColors.axisZ]} labelColor={palette.night} />
      </GizmoHelper>
    </SceneCanvas>
  );
}
