"use client";

import { useEffect, useRef } from "react";
import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { Box3, MathUtils, Sphere, Vector3, type PerspectiveCamera } from "three";
import { boundsOf } from "../core/geometry";
import { useEditor, type ViewName } from "../store/editorStore";
import { toolById } from "../tools/registry";

const { ACTION } = CameraControlsImpl;

function modelBox() {
  const bounds = boundsOf(useEditor.getState().doc);
  if (!bounds) return new Box3(new Vector3(-3, 0, -3), new Vector3(3, 2, 3));
  return new Box3(new Vector3(...bounds.min), new Vector3(...bounds.max));
}

/**
 * Camera: left-drag orbits (when the active tool allows), right-drag pans,
 * wheel zooms toward the cursor. Registers view actions for the toolbar.
 */
export function StudioCamera() {
  const ref = useRef<CameraControlsImpl>(null);
  const tool = useEditor((s) => s.tool);
  const registerView = useEditor((s) => s.registerView);

  useEffect(() => {
    const controls = ref.current;
    if (!controls) return;
    controls.mouseButtons.left = toolById[tool].leftButtonOrbits ? ACTION.ROTATE : ACTION.NONE;
    controls.mouseButtons.middle = ACTION.ROTATE;
    controls.mouseButtons.right = ACTION.TRUCK;
    controls.mouseButtons.wheel = ACTION.DOLLY;
  }, [tool]);

  useEffect(() => {
    const setView = (view: ViewName) => {
      const controls = ref.current;
      if (!controls) return;
      const box = modelBox();
      const center = box.getCenter(new Vector3());
      const size = box.getSize(new Vector3()).length();
      const d = Math.max(size * 1.6, 6);
      const offsets: Record<ViewName, [number, number, number]> = {
        iso: [d * 0.62, d * 0.5, d * 0.62],
        top: [0, d, 0.0001], // tiny offset keeps "up" well-defined looking straight down
        front: [0, 0, d],
      };
      const [ox, oy, oz] = offsets[view];
      void controls.setLookAt(center.x + ox, center.y + oy, center.z + oz, center.x, center.y, center.z, true);
    };
    // Zoom extents keeps the current viewing direction (camera-controls' fitToBox
    // would also snap the camera to the nearest axis view).
    const fitAll = () => {
      const controls = ref.current;
      if (!controls) return;
      const sphere = modelBox().getBoundingSphere(new Sphere());
      const camera = controls.camera as PerspectiveCamera;
      const halfFov = MathUtils.degToRad(camera.fov / 2);
      const fitHeight = sphere.radius / Math.sin(halfFov);
      const fitWidth = sphere.radius / Math.sin(Math.atan(Math.tan(halfFov) * camera.aspect));
      const distance = Math.max(fitHeight, fitWidth) * 1.15;
      const dir = controls.getPosition(new Vector3()).sub(controls.getTarget(new Vector3())).normalize();
      const eye = sphere.center.clone().addScaledVector(dir, distance);
      void controls.setLookAt(eye.x, eye.y, eye.z, sphere.center.x, sphere.center.y, sphere.center.z, true);
    };
    registerView({ setView, fitAll });
    return () => registerView(null);
  }, [registerView]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      dollyToCursor
      smoothTime={0.18}
      minDistance={0.5}
      maxDistance={400}
      maxPolarAngle={Math.PI / 2 - 0.02}
    />
  );
}
