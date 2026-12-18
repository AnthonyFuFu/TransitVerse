"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { SceneCanvas } from "@/shared/three/SceneCanvas";
import { useOrbRift } from "../store/orbRiftStore";
import { Atmosphere } from "./Atmosphere";
import { CameraRig } from "./CameraRig";
import { FrameState } from "./FrameState";
import { Lighting } from "./Lighting";
import { RiftContext } from "./RiftContext";
import { RunView } from "./RunView";
import { SceneKit } from "./SceneKit";
import { SimulationLoop } from "./SimulationLoop";
import { installSoftPointFalloff } from "./three/shaderPatch";

installSoftPointFalloff();

/** Shared resources, settings that touch them, and the current run. */
function RiftWorld() {
  const gl = useThree((s) => s.gl);
  const [kit] = useState(() => new SceneKit(gl.capabilities.getMaxAnisotropy()));
  const [frame] = useState(() => new FrameState());
  const session = useOrbRift((s) => s.session);
  const runId = useOrbRift((s) => s.runId);
  const shading = useOrbRift((s) => s.settings.shading);
  const mipmap = useOrbRift((s) => s.settings.mipmap);

  useEffect(() => () => kit.dispose(), [kit]);
  useEffect(() => kit.setShading(shading), [kit, shading]);
  useEffect(() => kit.textures.setMipmaps(mipmap), [kit, mipmap]);

  return (
    <RiftContext value={{ kit, frame }}>
      <SimulationLoop />
      <Atmosphere />
      <Lighting />
      <CameraRig />
      {session ? <RunView key={runId} session={session} /> : null}
    </RiftContext>
  );
}

/**
 * The game's 3D view. No tone mapping (colours are authored for direct output), pixel
 * ratio capped at 1.5 because every pixel runs several additive layers.
 */
export default function OrbRiftCanvas() {
  return (
    <SceneCanvas flat dpr={[1, 1.5]} camera={{ fov: 56, near: 0.1, far: 300, position: [0, 10, 6] }} gl={{ powerPreference: "high-performance" }}>
      <RiftWorld />
    </SceneCanvas>
  );
}
