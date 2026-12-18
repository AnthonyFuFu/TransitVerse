/**
 * One run of one maze: ball, tilt, jumps, traps and pads. Plain mutable state stepped by
 * the render loop (fixed 120 Hz physics with interpolation); React never owns it.
 */
import { compose, rotX, rotZ, translate, type Mat4 } from "../mat4";
import { BALL_R, Layout, PHYSICS_STEP, TILT_MAX, VISUAL_TILT } from "../layout";
import { jumpConfig, themeOf, trapConfig, type Theme } from "../levels";
import type { MazeDesign } from "../maze/generate";
import type { WallGrid } from "../maze/grid";
import type { Arena } from "./arena";
import { BoostPads } from "./boostPads";
import { Hazards } from "./hazards";
import { Jumps } from "./jumps";
import { MAX_PARTICLES, stepParticles } from "./particles";
import { stepBall } from "./physics";
import type { Ball, Particle, SessionEvents, Tilt } from "./types";

/** At most this many physics steps per frame; beyond that the backlog is dropped. */
const MAX_STEPS = 16;
/** Cells around the ball revealed on the minimap. */
const SIGHT = 2;

export type SessionStatus = "ready" | "playing" | "won" | "lost";

export class GameSession implements Arena {
  readonly g: WallGrid;
  readonly W: number;
  readonly layout: Layout;
  readonly exit: readonly [number, number];
  readonly theme: Theme;
  readonly ball: Ball;
  readonly tilt: Tilt = { x: 0, z: 0, vx: 0, vz: 0 };
  readonly parts: Particle[] = [];
  readonly sky = { flash: 0 };
  /** Minimap fog of war. */
  readonly seen: Uint8Array[];
  readonly jumps: Jumps;
  readonly hazards: Hazards;
  readonly boosts: BoostPads;

  status: SessionStatus = "ready";
  elapsed = 0;
  /** Distance rolled, in world units (metres). */
  distance = 0;
  private acc = 0;
  private trailAcc = 0;

  constructor(readonly design: MazeDesign, readonly level: number, readonly events: SessionEvents) {
    this.g = design.g;
    this.W = design.W;
    this.exit = design.exit;
    this.layout = new Layout(design.W);
    this.theme = themeOf(level);
    this.seen = Array.from({ length: this.W }, () => new Uint8Array(this.W));
    const start = this.layout.center(1);
    this.ball = { x: start, z: start, px: start, pz: start, vx: 0, vz: 0, y: 0, R: [1, 0, 0, 0, 1, 0, 0, 0, 1], air: null, fall: null, cool: 0, land: null };
    this.jumps = new Jumps(this, jumpConfig(level, design.C));
    this.hazards = new Hazards(this, trapConfig(level), this.jumps.used);
    this.boosts = new BoostPads(this, new Set([...this.jumps.used, ...this.hazards.pickCells()]));
  }

  get running() {
    return this.status === "playing";
  }

  start() {
    if (this.status === "ready") this.status = "playing";
  }

  /** Simulation step, only while playing. `tx`, `tz` ∈ [−1, 1] is the desired tilt. */
  update(dt: number, tx: number, tz: number) {
    if (!this.running) return;
    const { tilt, ball, layout } = this;
    const kp = 1 - Math.exp(-dt * 7), kv = 1 - Math.exp(-dt * 3.2);
    tilt.x += (tx * TILT_MAX - tilt.x) * kp;
    tilt.z += (tz * TILT_MAX - tilt.z) * kp;
    tilt.vx += (tilt.x * VISUAL_TILT - tilt.vx) * kv;
    tilt.vz += (tilt.z * VISUAL_TILT - tilt.vz) * kv;

    this.acc += dt;
    let n = 0;
    while (this.acc >= PHYSICS_STEP && n < MAX_STEPS) {
      ball.px = ball.x;
      ball.pz = ball.z;
      this.physicsStep(PHYSICS_STEP);
      this.acc -= PHYSICS_STEP;
      n++;
    }
    if (n >= MAX_STEPS) this.acc = 0;

    this.elapsed += dt;
    this.distance += Math.hypot(ball.vx, ball.vz) * dt;
    const cx = layout.indexAt(ball.x), cz = layout.indexAt(ball.z);
    for (let z = cz - SIGHT; z <= cz + SIGHT; z++)
      for (let x = cx - SIGHT; x <= cx + SIGHT; x++) if (x >= 0 && z >= 0 && x < this.W && z < this.W) this.seen[z][x] = 1;

    this.boosts.update(dt);
    this.hazards.update(dt);
    if (this.hazards.hp <= 0) {
      this.status = "lost";
      return;
    }
    if (!ball.air && !ball.fall && cx === this.exit[0] && cz === this.exit[1]) {
      this.status = "won";
      this.events.won();
    }
  }

  private physicsStep(h: number) {
    if (this.jumps.stepAirborne(h)) return;
    stepBall(this, h);
    this.jumps.afterRoll(h);
  }

  /** Per-frame visuals that run even when paused: particles, lightning, pad highlights. */
  animate(dt: number) {
    const { ball, parts, theme, sky } = this;
    if (theme.bolt && Math.random() < theme.bolt * dt) sky.flash = 1;
    sky.flash *= Math.exp(-dt * 7);
    this.jumps.animate();

    const [bx, bz] = this.ballPosition();
    if (this.running) {
      this.trailAcc += dt * (14 + Math.hypot(ball.vx, ball.vz) * 22);
      while (this.trailAcc > 1 && parts.length < MAX_PARTICLES) {
        this.trailAcc--;
        const a = Math.random() * Math.PI * 2, r = BALL_R * 0.9;
        parts.push({
          x: bx + Math.cos(a) * r,
          y: BALL_R + (Math.random() - 0.5) * 0.3,
          z: bz + Math.sin(a) * r,
          vx: -ball.vx * 0.15 + Math.cos(a) * 0.3,
          vy: 0.3 + Math.random() * 0.5,
          vz: -ball.vz * 0.15 + Math.sin(a) * 0.3,
          life: 0.4 + Math.random() * 0.6,
          t: 0,
          s: 0.05 + Math.random() * 0.06,
          c: [2.2, 1.1, 0.25],
        });
      }
    }
    // Motes rising from the exit circle.
    if (Math.random() < dt * 18) {
      const [ex, ez] = this.exitPosition(), a = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.25;
      parts.push({ x: ex + Math.cos(a) * r, y: 0.05, z: ez + Math.sin(a) * r, vx: 0, vy: 0.6 + Math.random() * 0.6, vz: 0, life: 1.2, t: 0, s: 0.06, c: [0.3, 1.6, 1.3] });
    }
    stepParticles(parts, dt);
  }

  /** Ball position interpolated between physics steps. */
  ballPosition(): [number, number] {
    const a = this.acc / PHYSICS_STEP, b = this.ball;
    return [b.px + (b.x - b.px) * a, b.pz + (b.z - b.pz) * a];
  }

  exitPosition(): [number, number] {
    return [this.layout.center(this.exit[0]), this.layout.center(this.exit[1])];
  }

  /** Platform model matrix M = T·Rx(θz)·Rz(−θx)·T⁻¹, pivoting on the ball when following it. */
  platformMatrix(): Mat4 {
    const [bx, bz] = this.ballPosition(), half = this.layout.size / 2;
    const px = this.layout.follow ? bx : half, pz = this.layout.follow ? bz : half;
    return compose(translate(px - half, 0, pz - half), rotX(this.tilt.vz), rotZ(-this.tilt.vx), translate(-px, 0, -pz));
  }
}
