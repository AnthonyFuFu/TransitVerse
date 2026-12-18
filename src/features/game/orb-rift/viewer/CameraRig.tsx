"use client";

import { useFrame } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";
import { useOrbRift } from "../store/orbRiftStore";
import { useRift } from "./RiftContext";

/** The slider's FOV is scaled to this (the original game's look). */
const FOV_SCALE = 0.8;

/** Perspective camera looking down at the platform, easing after the ball on large mazes. */
export function CameraRig() {
  const { frame, kit } = useRift();
  const fov = useOrbRift((s) => s.settings.fov) * FOV_SCALE;

  useFrame((state) => {
    const camera = state.camera as PerspectiveCamera;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.set(...frame.eye);
    camera.lookAt(...frame.camTarget);
    kit.setViewport(state.gl.domElement.height, fov, frame.cameraDistance);
  });

  return null;
}
