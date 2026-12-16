"use client";

import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { CameraControls, CameraControlsImpl, OrthographicCamera } from "@react-three/drei";
import { Box3, MathUtils, Sphere, Vector3, type OrthographicCamera as OrthoCam, type PerspectiveCamera } from "three";
import { boundsOf } from "../core/geometry";
import type { Vec3 } from "../core/types";
import { useEditor, type ViewName, type ViewSnapshot } from "../store/editorStore";
import { toolById } from "../tools/registry";

const { ACTION } = CameraControlsImpl;

function modelBox() {
  const bounds = boundsOf(useEditor.getState().doc);
  if (!bounds) return new Box3(new Vector3(-3, 0, -3), new Vector3(3, 2, 3));
  return new Box3(new Vector3(...bounds.min), new Vector3(...bounds.max));
}

const isOrtho = (c: unknown): c is OrthoCam => !!(c as OrthoCam).isOrthographicCamera;
const toVec3 = (v: Vector3): Vec3 => [v.x, v.y, v.z];
/** Camera distance at which a perspective camera shows `height` world units at the target. */
const distanceFor = (height: number, fov: number) => height / (2 * Math.tan(MathUtils.degToRad(fov / 2)));

/**
 * Camera: left-drag orbits (when the active tool allows), right-drag pans,
 * wheel zooms toward the cursor. Perspective or orthographic ("無透視"); switching
 * keeps the view direction, target and framing. Registers view actions for the UI.
 */
export function StudioCamera() {
  const ref = useRef<CameraControlsImpl>(null);
  const tool = useEditor((s) => s.tool);
  const registerView = useEditor((s) => s.registerView);
  const projection = useEditor((s) => s.projection);
  const fov = useEditor((s) => s.fov);
  const camera = useThree((s) => s.camera);
  const getState = useThree((s) => s.get);
  const lastFov = useRef(fov);

  // Mouse mapping — re-applied when the camera (and so the controls) is replaced.
  useEffect(() => {
    const controls = ref.current;
    if (!controls) return;
    controls.mouseButtons.left = toolById[tool].leftButtonOrbits ? ACTION.ROTATE : ACTION.NONE;
    controls.mouseButtons.middle = ACTION.ROTATE;
    controls.mouseButtons.right = ACTION.TRUCK;
    // Orthographic cameras can't dolly (distance changes nothing): they zoom instead.
    controls.mouseButtons.wheel = isOrtho(camera) ? ACTION.ZOOM : ACTION.DOLLY;
  }, [tool, camera]);

  // A new camera took over: put it where the previous one was looking.
  useEffect(() => {
    const controls = ref.current;
    const view = useEditor.getState().pendingView;
    if (!controls || !view) return;
    const target = new Vector3(...view.target);
    const dir = new Vector3(...view.position).sub(target).normalize();
    const { size } = getState();
    if (isOrtho(camera)) {
      // Keep the camera well back so nothing in front of the target gets clipped.
      const eye = target.clone().addScaledVector(dir, Math.max(view.height * 2, 20));
      void controls.setLookAt(eye.x, eye.y, eye.z, target.x, target.y, target.z, false);
      void controls.zoomTo(size.height / view.height, false);
    } else {
      const eye = target.clone().addScaledVector(dir, distanceFor(view.height, (camera as PerspectiveCamera).fov));
      void controls.zoomTo(1, false);
      void controls.setLookAt(eye.x, eye.y, eye.z, target.x, target.y, target.z, false);
    }
    useEditor.setState({ pendingView: null });
  }, [camera, getState]);

  // Changing the field of view is a dolly zoom: the target keeps its size on
  // screen, only the strength of perspective changes.
  useEffect(() => {
    const controls = ref.current;
    if (!controls || isOrtho(controls.camera)) return;
    const persp = controls.camera as PerspectiveCamera;
    if (persp.fov !== fov) {
      const height = 2 * controls.distance * Math.tan(MathUtils.degToRad(lastFov.current / 2));
      persp.fov = fov;
      persp.updateProjectionMatrix();
      void controls.dollyTo(distanceFor(height, fov), false);
    }
    lastFov.current = fov;
  }, [fov, camera]);

  useEffect(() => {
    const snapshot = (): ViewSnapshot => {
      const controls = ref.current!;
      const cam = controls.camera;
      const target = controls.getTarget(new Vector3());
      const position = controls.getPosition(new Vector3());
      const height = isOrtho(cam)
        ? (cam.top - cam.bottom) / cam.zoom
        : 2 * position.distanceTo(target) * Math.tan(MathUtils.degToRad((cam as PerspectiveCamera).fov / 2));
      return { position: toVec3(position), target: toVec3(target), height };
    };

    /** Frame a bounding sphere from direction `dir`: dolly for perspective, zoom for ortho. */
    const frame = (sphere: Sphere, dir: Vector3, smooth: boolean) => {
      const controls = ref.current;
      if (!controls) return;
      const cam = controls.camera;
      const { size } = getState();
      const c = sphere.center;
      if (isOrtho(cam)) {
        const eye = c.clone().addScaledVector(dir, Math.max(sphere.radius * 4, 20));
        void controls.setLookAt(eye.x, eye.y, eye.z, c.x, c.y, c.z, smooth);
        const fit = Math.min(size.width, size.height) / (2 * sphere.radius * 1.15);
        void controls.zoomTo(fit, smooth);
        return;
      }
      const persp = cam as PerspectiveCamera;
      const halfFov = MathUtils.degToRad(persp.fov / 2);
      const fitHeight = sphere.radius / Math.sin(halfFov);
      const fitWidth = sphere.radius / Math.sin(Math.atan(Math.tan(halfFov) * persp.aspect));
      const eye = c.clone().addScaledVector(dir, Math.max(fitHeight, fitWidth) * 1.15);
      void controls.setLookAt(eye.x, eye.y, eye.z, c.x, c.y, c.z, smooth);
    };

    const setView = (view: ViewName) => {
      const dirs: Record<ViewName, [number, number, number]> = {
        iso: [0.62, 0.5, 0.62],
        top: [0, 1, 0.0001], // tiny offset keeps "up" well-defined looking straight down
        front: [0, 0, 1],
      };
      const sphere = modelBox().getBoundingSphere(new Sphere());
      sphere.radius = Math.max(sphere.radius, 2.5);
      frame(sphere, new Vector3(...dirs[view]).normalize(), true);
    };
    // Zoom extents keeps the current viewing direction (camera-controls' fitToBox
    // would also snap the camera to the nearest axis view).
    const fitAll = () => {
      const controls = ref.current;
      if (!controls) return;
      const dir = controls.getPosition(new Vector3()).sub(controls.getTarget(new Vector3())).normalize();
      frame(modelBox().getBoundingSphere(new Sphere()), dir, true);
    };
    registerView({ setView, fitAll, snapshot });
    return () => registerView(null);
  }, [registerView, getState]);

  return (
    <>
      {projection === "orthographic" && <OrthographicCamera makeDefault near={-500} far={2000} />}
      <CameraControls
        ref={ref}
        makeDefault
        dollyToCursor
        smoothTime={0.18}
        minDistance={0.5}
        maxDistance={400}
        minZoom={2}
        maxZoom={4000}
        maxPolarAngle={Math.PI / 2 - 0.02}
      />
    </>
  );
}
