/**
 * Jump pads and pits on top of JUMP.plan.
 * Trigger: ball within 0.42 of a pad, tilted past half the maximum toward the arrow and
 * within 45° of it; the landing cell must be left before another trigger. Flight is a
 * fixed parabola y = h·4s(1−s) to the planned cell. Falling into a pit costs no hp: the
 * ball returns to the last safe cell after 0.55 s.
 */
import { TILT_MAX } from "../layout";
import { plan, type JumpCheck, type JumpConfig } from "../maze/jump";
import type { Arena } from "./arena";
import { radialBurst } from "./particles";
import { sparks } from "./physics";
import type { JumpPad, Pit } from "./types";

const PAD_RADIUS = 0.42;
const PIT_EDGE = 0.38;
const FALL_TIME = 0.55;

export class Jumps {
  readonly pads: JumpPad[] = [];
  readonly pits: Pit[] = [];
  readonly pitSet = new Set<number>();
  /** Cells taken by pads and pits (kept clear of pickups and boost pads). */
  readonly used = new Set<number>();
  check: JumpCheck | null = null;
  safe: [number, number];
  jumps = 0;
  falls = 0;
  private warned = false;

  constructor(private readonly arena: Arena, cfg: JumpConfig | null) {
    const { layout } = arena;
    this.safe = [layout.center(1), layout.center(1)];
    if (!cfg) return;
    const { g, W } = arena, p = plan(g, W, cfg, Math.random);
    this.check = p.check;
    for (const a of p.arcs)
      this.pads.push({ ...a, ux: a.u % W, uz: (a.u / W) | 0, vx: a.v % W, vz: (a.v / W) | 0, ph: Math.random() * 6, flash: 0 });
    for (const q of p.pits) {
      this.pits.push({ x: q.p % W, z: (q.p / W) | 0 });
      this.pitSet.add(q.p);
      for (const c of [q.p, q.a, q.b]) this.used.add(c);
    }
    for (const a of p.arcs) {
      this.used.add(a.u);
      this.used.add(a.v);
    }
  }

  /** Advances a flight or a fall. Returns true when the ball is not on the floor. */
  stepAirborne(h: number) {
    const { ball } = this.arena;
    if (ball.fall) {
      const f = ball.fall;
      f.t += h;
      ball.y = -9 * f.t * f.t;
      if (f.t >= FALL_TIME) {
        ball.fall = null;
        ball.y = 0;
        ball.x = ball.px = f.rx;
        ball.z = ball.pz = f.rz;
        ball.vx = ball.vz = 0;
        ball.cool = 0.25;
      }
      return true;
    }
    if (ball.air) {
      const a = ball.air;
      a.t += h;
      const s = Math.min(1, a.t / a.T);
      ball.x = a.x0 + (a.x1 - a.x0) * s;
      ball.z = a.z0 + (a.z1 - a.z0) * s;
      ball.y = a.h * 4 * s * (1 - s);
      if (s >= 1) {
        ball.air = null;
        ball.y = 0;
        ball.vx = a.d[0] * a.v;
        ball.vz = a.d[1] * a.v;
        ball.cool = 0.3;
        ball.land = [a.x1, a.z1];
        sparks(this.arena, 0, -1, 2.5);
      }
      return true;
    }
    return false;
  }

  /** After rolling: pit falls, safe-cell bookkeeping and pad triggers. */
  afterRoll(h: number) {
    const { ball, tilt, layout, W } = this.arena;
    ball.cool = Math.max(0, ball.cool - h);
    const cx = layout.indexAt(ball.x), cz = layout.indexAt(ball.z);
    if (this.pitSet.has(cz * W + cx)) {
      if (Math.abs(ball.x - layout.center(cx)) < PIT_EDGE && Math.abs(ball.z - layout.center(cz)) < PIT_EDGE) {
        ball.fall = { t: 0, rx: this.safe[0], rz: this.safe[1] };
        ball.vx = ball.vz = 0;
        this.falls++;
        if (!this.warned) {
          this.warned = true;
          this.arena.events.toast("掉進坑洞了！不扣血，回到坑邊。朝金色箭頭方向滾或傾斜就能跳過去");
        }
      }
      return;
    }
    if (cx % 2 && cz % 2 && Math.abs(ball.x - layout.center(cx)) < 0.3 && Math.abs(ball.z - layout.center(cz)) < 0.3)
      this.safe = [layout.center(cx), layout.center(cz)];
    if (ball.land) {
      // Leave the landing cell first, so braking there doesn't bounce the ball back.
      if (Math.hypot(ball.x - ball.land[0], ball.z - ball.land[1]) > 0.6) ball.land = null;
      else return;
    }
    if (ball.cool > 0) return;
    const st = 0.5 * Math.sin(TILT_MAX), sx = Math.sin(tilt.x), sz = Math.sin(tilt.z);
    for (const a of this.pads) {
      const dx = ball.x - layout.center(a.ux), dz = ball.z - layout.center(a.uz);
      if (dx * dx + dz * dz > PAD_RADIUS * PAD_RADIUS) continue;
      const along = sx * a.d[0] + sz * a.d[1], side = Math.abs(sx * a.d[1] - sz * a.d[0]);
      if (along > st && along > side) {
        this.launch(a);
        break;
      }
    }
  }

  private launch(a: JumpPad) {
    const { ball, layout, parts } = this.arena, v = Math.hypot(ball.vx, ball.vz);
    a.flash = 1;
    this.jumps++;
    ball.air = {
      t: 0,
      T: 0.36 + 0.14 * a.w,
      x0: ball.x,
      z0: ball.z,
      x1: layout.center(a.vx),
      z1: layout.center(a.vz),
      h: a.w > 1 ? 0.85 : 1.05,
      d: a.d,
      v: Math.max(1.4, Math.min(4, v * 0.7)),
    };
    radialBurst(parts, {
      n: 14,
      x: ball.x,
      y: 0.1,
      z: ball.z,
      speed: [1.6, 1.6],
      vy: [0.8, 2.2],
      life: [0.5, 0.5],
      size: 0.07,
      color: a.kind === "must" ? [1.6, 1.1, 0.3] : [0.4, 1.2, 1.6],
    });
  }

  /** Pad highlight decays per frame. */
  animate() {
    for (const a of this.pads) a.flash = Math.max(0, a.flash - 0.03);
  }
}
