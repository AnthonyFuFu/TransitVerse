"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group } from "three";
import type { GameSession } from "../core/session/GameSession";
import { useOrbRift } from "../store/orbRiftStore";
import { useRift } from "./RiftContext";
import { RunVisuals } from "./visuals/RunVisuals";

/** Builds the three.js objects for one maze and updates them every frame. */
export function RunView({ session }: { session: GameSession }) {
  const { kit, frame } = useRift();
  const scene = useThree((s) => s.scene);
  const platform = useRef<Group>(null);
  const visuals = useRef<RunVisuals | null>(null);

  useEffect(() => {
    if (!platform.current) return;
    const v = new RunVisuals(session, kit, scene, platform.current);
    visuals.current = v;
    frame.reset(session);
    useOrbRift.getState().setMeshStats({ triangles: v.build.triangles, vertices: v.build.vertices });
    return () => {
      visuals.current = null;
      v.dispose();
    };
  }, [session, kit, scene, frame]);

  useFrame(() => visuals.current?.update(frame));

  // The tilting platform: its matrix is the platform model matrix M.
  return <group ref={platform} matrixAutoUpdate={false} />;
}
