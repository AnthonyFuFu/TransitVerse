/** Visual-only particles, simulated in platform coordinates. */
import type { RGB } from "../levels";
import { uniform } from "../random";
import type { Particle } from "./types";

export const MAX_PARTICLES = 320;

type Range = [number, number];
export type RadialBurst = { n: number; x: number; y: number; z: number; speed: Range; vy: Range; life: Range; size: number; color: RGB };

/** Particles flying out in random horizontal directions. */
export function radialBurst(parts: Particle[], b: RadialBurst) {
  for (let i = 0; i < b.n; i++) {
    const a = Math.random() * Math.PI * 2, s = uniform(...b.speed);
    parts.push({
      x: b.x,
      y: b.y,
      z: b.z,
      vx: Math.cos(a) * s,
      vy: uniform(...b.vy),
      vz: Math.sin(a) * s,
      life: uniform(...b.life),
      t: 0,
      s: b.size,
      c: b.color,
    });
  }
}

/** Integrates and expires particles: drag on xz, light gravity. */
export function stepParticles(parts: Particle[], dt: number) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.t += dt;
    if (p.t > p.life) {
      parts.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vx *= 0.96;
    p.vz *= 0.96;
    p.vy -= 0.4 * dt;
  }
}
