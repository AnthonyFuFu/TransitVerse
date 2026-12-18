"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { PerspectiveCamera } from "three";
import { useOrbRift } from "../store/orbRiftStore";
import { useRift } from "./RiftContext";

/** Longest frame step; a stalled tab resumes without the ball tunnelling. */
const MAX_DT = 0.05;
/** HUD refresh interval (s). */
const HUD_INTERVAL = 0.1;
const FPS_WINDOW = 0.5;

/**
 * Steps the game before anything draws (negative priority keeps R3F's automatic render):
 * simulation, per-frame derived state, then the throttled HUD numbers for React.
 */
export function SimulationLoop() {
  const { frame } = useRift();
  const meter = useRef({ hud: 0, frames: 0, time: 0, fps: 0 });

  useFrame((state, delta) => {
    const store = useOrbRift.getState(), session = store.session;
    if (!session) return;
    const dt = Math.min(delta, MAX_DT);
    const { tx, tz } = store.input.axis();
    session.update(dt, tx, tz);
    session.animate(dt);
    const camera = state.camera as PerspectiveCamera;
    frame.update(session, dt, state.clock.elapsedTime, camera.aspect, camera.fov);

    const m = meter.current;
    m.frames++;
    m.time += delta;
    if (m.time > FPS_WINDOW) {
      m.fps = Math.round(m.frames / m.time);
      m.frames = 0;
      m.time = 0;
    }
    m.hud += delta;
    if (m.hud > HUD_INTERVAL) {
      m.hud = 0;
      store.setHud({ elapsed: session.elapsed, distance: session.distance, fps: m.fps });
    }
  }, -1);

  return null;
}
