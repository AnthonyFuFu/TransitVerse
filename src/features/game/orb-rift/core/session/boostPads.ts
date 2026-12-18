/** Boost pads: on straight corridor cells only, ≥ 4 cells apart; entering multiplies speed by 1.3. */
import { openDegree } from "../maze/grid";
import type { Arena, CellSet } from "./arena";
import { radialBurst } from "./particles";
import type { Pad } from "./types";

const BOOST = 1.3;
const ENTER = 0.42;
const LEAVE = 0.55;
/** A slow ball gets this speed instead of a multiplier. */
const KICK_SPEED = 2;

export class BoostPads {
  readonly list: Pad[] = [];

  constructor(private readonly arena: Arena, reserved: CellSet) {
    const { g, W, exit, layout } = arena;
    const cand: [number, number][] = [];
    for (let z = 1; z < W; z += 2)
      for (let x = 1; x < W; x += 2) {
        if (x + z < 5 || (x === exit[0] && z === exit[1]) || reserved.has(z * W + x)) continue;
        const horizontal = !g[z][x - 1] && !g[z][x + 1], vertical = !g[z - 1][x] && !g[z + 1][x];
        if (openDegree(g, x, z) === 2 && (horizontal || vertical)) cand.push([x, z]);
      }
    const n = Math.max(2, Math.round((W >> 1) * (W >> 1) * 0.035));
    for (let i = 0; i < n && cand.length; i++) {
      const [x, z] = cand.splice((Math.random() * cand.length) | 0, 1)[0];
      for (let k = cand.length - 1; k >= 0; k--) if (Math.abs(cand[k][0] - x) + Math.abs(cand[k][1] - z) <= 4) cand.splice(k, 1);
      this.list.push({ x: layout.center(x), z: layout.center(z), inside: false, flash: 0, ph: Math.random() * 6 });
    }
  }

  update(dt: number) {
    const { ball, tilt, parts } = this.arena;
    if (ball.air || ball.fall) return;
    for (const p of this.list) {
      p.flash = Math.max(0, p.flash - dt * 2);
      const d = Math.hypot(ball.x - p.x, ball.z - p.z);
      if (d < ENTER && !p.inside) {
        p.inside = true;
        p.flash = 1;
        const v = Math.hypot(ball.vx, ball.vz);
        if (v < 1.2) {
          const a = Math.atan2(ball.vz || tilt.z, ball.vx || tilt.x);
          ball.vx = Math.cos(a) * KICK_SPEED;
          ball.vz = Math.sin(a) * KICK_SPEED;
        } else {
          ball.vx *= BOOST;
          ball.vz *= BOOST;
        }
        radialBurst(parts, { n: 18, x: p.x, y: 0.1, z: p.z, speed: [2.2, 2.2], vy: [0.6, 1.8], life: [0.5, 0.5], size: 0.07, color: [0.8, 1.6, 0.3] });
      } else if (d > LEAVE) p.inside = false;
    }
  }
}

