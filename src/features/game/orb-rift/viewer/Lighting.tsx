"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { AmbientLight, DirectionalLight, PointLight } from "three";
import { norm, type Vec3 } from "../core/mat4";
import { useOrbRift } from "../store/orbRiftStore";
import { useRift } from "./RiftContext";
import { SOFT_DECAY } from "./three/shaderPatch";

const SUN_DIR = norm([-0.42, 0.84, 0.34]);
const SUN_BASE = [0.62, 0.66, 0.86];

/**
 * Ambient + a shadow-casting sun whose orthographic shadow camera follows the view, and
 * two soft point lights on the orb and the exit. Colours follow the world theme.
 */
export function Lighting() {
  const { frame } = useRift();
  const ambient = useRef<AmbientLight>(null);
  const sun = useRef<DirectionalLight>(null);
  const orbLight = useRef<PointLight>(null);
  const exitLight = useRef<PointLight>(null);

  useFrame(() => {
    const session = useOrbRift.getState().session;
    if (!session || !ambient.current || !sun.current || !orbLight.current || !exitLight.current) return;
    const Q = session.theme, { layout } = session, c = frame.camTarget;

    const r = layout.follow ? 11 : layout.size * 0.78 + 1, light = sun.current, cam = light.shadow.camera;
    light.position.set(c[0] + SUN_DIR[0] * r * 3, c[1] + SUN_DIR[1] * r * 3, c[2] + SUN_DIR[2] * r * 3);
    light.target.position.set(c[0], c[1], c[2]);
    light.target.updateMatrixWorld();
    if (cam.right !== r) {
      cam.left = cam.bottom = -r;
      cam.right = cam.top = r;
      cam.near = 0.1;
      cam.far = r * 6;
      cam.updateProjectionMatrix();
    }
    light.color.setRGB(...(SUN_BASE.map((v, i) => v * (1 - Q.dmg * 0.35) + Q.rune[i] * 0.4 * Q.dmg) as Vec3));
    ambient.current.color.setRGB(...(Q.fog.map((v, i) => v * 1.3 + [0.03, 0.03, 0.06][i] + frame.flash * [0.5, 0.45, 0.7][i]) as Vec3));

    const [bx, by, bz] = frame.ball, [ex, ez] = session.exitPosition(), p = frame.pulse;
    orbLight.current.position.set(...frame.toWorld([bx, by + 0.15, bz]));
    orbLight.current.color.setRGB(2.6 * p, 1.25 * p, 0.35 * p);
    exitLight.current.position.set(...frame.toWorld([ex, 0.5, ez]));
  });

  return (
    <>
      <ambientLight ref={ambient} intensity={Math.PI} />
      <directionalLight
        ref={sun}
        intensity={Math.PI}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.015}
      />
      <pointLight ref={orbLight} intensity={Math.PI} distance={0} decay={SOFT_DECAY} />
      <pointLight ref={exitLight} intensity={Math.PI} distance={0} decay={SOFT_DECAY} color={[0.2, 1.2, 1]} />
    </>
  );
}
