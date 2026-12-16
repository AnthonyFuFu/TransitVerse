"use client";

import { GizmoHelper, GizmoViewport, Grid, OrbitControls } from "@react-three/drei";
import { SceneCanvas } from "@/shared/three/SceneCanvas";
import { palette } from "@/shared/three/palette";

export default function StudioScene() {
  return (
    <SceneCanvas camera={{ position: [8, 7, 10], fov: 40 }} shadows={false}>
      <hemisphereLight args={[palette.sky, palette.nightDeep, 1]} />
      <Grid
        infiniteGrid
        cellSize={0.5}
        cellThickness={0.6}
        cellColor="#33415f"
        sectionSize={5}
        sectionThickness={1}
        sectionColor={palette.fog}
        fadeDistance={60}
        fadeStrength={1.5}
      />
      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.02} />
      <GizmoHelper alignment="bottom-right" margin={[80, 120]}>
        <GizmoViewport axisColors={["#ff7a7a", "#9be38b", palette.wire]} labelColor={palette.night} />
      </GizmoHelper>
    </SceneCanvas>
  );
}
