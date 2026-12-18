/**
 * Rolling-ball physics on the tilted platform: gravity component g·sinθ, rolling damping,
 * circle-vs-wall-box collision with restitution, rotation accumulated by Rodrigues' formula.
 */
import { BALL_R } from "../layout";
import type { Arena } from "./arena";
import type { Ball } from "./types";

const GRAVITY = 32;
const DAMPING = 0.22;
const RESTITUTION = 1.3;
/** Max travel per collision sub-step. */
const SUBSTEP = 0.04;
/** Impact speed that throws sparks. */
const SPARK_SPEED = 1.5;

export function stepBall(arena: Arena, h: number) {
  const { ball, tilt } = arena;
  ball.vx += GRAVITY * Math.sin(tilt.x) * h;
  ball.vz += GRAVITY * Math.sin(tilt.z) * h;
  const damp = Math.exp(-DAMPING * h);
  ball.vx *= damp;
  ball.vz *= damp;
  const v = Math.hypot(ball.vx, ball.vz), n = Math.max(1, Math.ceil((v * h) / SUBSTEP));
  for (let s = 0; s < n; s++) {
    ball.x += (ball.vx * h) / n;
    ball.z += (ball.vz * h) / n;
    collide(arena);
  }
  roll(ball, h);
}

/** Rolling without slipping: rotate about the axis perpendicular to velocity by |v|·h / r. */
function roll(ball: Ball, h: number) {
  const v = Math.hypot(ball.vx, ball.vz);
  if (v <= 1e-4) return;
  const ax = ball.vz / v, az = -ball.vx / v, th = (v * h) / BALL_R, c = Math.cos(th), si = Math.sin(th), t = 1 - c;
  const Rm = [t * ax * ax + c, si * az, t * ax * az, -si * az, c, si * ax, t * ax * az, -si * ax, t * az * az + c];
  const O = ball.R, out = new Array<number>(9);
  for (let cc = 0; cc < 3; cc++)
    for (let r = 0; r < 3; r++) {
      let x = 0;
      for (let q = 0; q < 3; q++) x += Rm[q * 3 + r] * O[cc * 3 + q];
      out[cc * 3 + r] = x;
    }
  ball.R = out;
}

/** Pushes the ball out of nearby wall boxes along the closest-point normal and reflects velocity. */
function collide(arena: Arena) {
  const { ball, g, W, layout } = arena, X0 = layout.X0;
  const i0 = layout.indexAt(ball.x - BALL_R), i1 = layout.indexAt(ball.x + BALL_R);
  const j0 = layout.indexAt(ball.z - BALL_R), j1 = layout.indexAt(ball.z + BALL_R);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      if (i < 0 || j < 0 || i >= W || j >= W || !g[j][i]) continue;
      const px = Math.max(X0[i], Math.min(X0[i + 1], ball.x)), pz = Math.max(X0[j], Math.min(X0[j + 1], ball.z));
      const dx = ball.x - px, dz = ball.z - pz, d = Math.hypot(dx, dz);
      if (d >= BALL_R || d < 1e-6) continue;
      const nx = dx / d, nz = dz / d;
      ball.x = px + nx * BALL_R;
      ball.z = pz + nz * BALL_R;
      const vn = ball.vx * nx + ball.vz * nz;
      if (vn < 0) {
        ball.vx -= RESTITUTION * vn * nx;
        ball.vz -= RESTITUTION * vn * nz;
        if (vn < -SPARK_SPEED) sparks(arena, nx, nz, -vn);
      }
    }
}

/** Sparks thrown back from the contact point. */
export function sparks(arena: Arena, nx: number, nz: number, s: number) {
  const { ball, parts } = arena;
  for (let i = 0; i < Math.min(14, s * 4); i++)
    parts.push({
      x: ball.x - nx * BALL_R,
      y: BALL_R,
      z: ball.z - nz * BALL_R,
      vx: nx * s * 0.6 + (Math.random() - 0.5) * 2,
      vy: Math.random() * 2.2,
      vz: nz * s * 0.6 + (Math.random() - 0.5) * 2,
      life: 0.5 + Math.random() * 0.4,
      t: 0,
      s: 0.09,
      c: [2.4, 1.2, 0.3],
    });
}
