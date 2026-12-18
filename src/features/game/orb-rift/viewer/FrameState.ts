/**
 * Values derived once per frame and read by every visual: platform matrix, smoothed
 * camera target and eye, interpolated ball, pulse and lightning flash.
 */
import { BALL_R } from "../core/layout";
import { transformPoint, type Mat4, type Vec3 } from "../core/mat4";
import type { RGB } from "../core/levels";
import type { GameSession } from "../core/session/GameSession";

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Camera distance when following the ball. */
const FOLLOW_DISTANCE = 10.5;
/** World width that must stay in view when following the ball. */
const FOLLOW_VIEW_WIDTH = 9;

export class FrameState {
  /** Platform model matrix. */
  M: Mat4 = IDENTITY;
  camTarget: Vec3 = [0, 0, 0];
  eye: Vec3 = [0, 10, 6];
  cameraDistance = 10;
  /** Seconds since the scene started (drives animation). */
  T = 0;
  dt = 1 / 60;
  /** Ball centre in platform coordinates (y includes jumps and falls). */
  ball: Vec3 = [0, BALL_R, 0];
  /** Ball glow pulse. */
  pulse = 1;
  /** Flickering lightning flash this frame. */
  flash = 0;
  fog: RGB = [0, 0, 0];

  /** Snaps the camera to a new run's start. */
  reset(session: GameSession) {
    const { layout, ball } = session, half = layout.size / 2;
    this.camTarget = layout.follow ? [ball.x - half, BALL_R, ball.z - half] : [0, 0, 0];
  }

  /** `aspect` and `fovDeg` describe the camera, so narrow (portrait) screens pull back to fit the width. */
  update(session: GameSession, dt: number, time: number, aspect: number, fovDeg: number) {
    const { layout, theme } = session;
    this.dt = dt;
    this.T = time;
    this.M = session.platformMatrix();
    const [bx, bz] = session.ballPosition();
    this.ball = [bx, BALL_R + session.ball.y, bz];
    this.pulse = 0.85 + 0.15 * Math.sin(time * 5.3) + 0.06 * Math.sin(time * 13.1);
    this.flash = session.sky.flash * (0.6 + 0.4 * Math.random());
    this.fog = theme.fog.map((v, i) => v + this.flash * [0.35, 0.3, 0.5][i]) as RGB;

    const target: Vec3 = layout.follow ? transformPoint(this.M, [bx, BALL_R, bz]) : [0, 0, 0];
    const k = 1 - Math.exp(-dt * 4);
    this.camTarget = this.camTarget.map((v, i) => v + (target[i] - v) * k) as Vec3;
    const framing = layout.follow ? FOLLOW_DISTANCE : layout.size * 1.02 + 4.5;
    const halfWidth = (layout.follow ? FOLLOW_VIEW_WIDTH : layout.size * 1.1) / 2;
    const fitWidth = halfWidth / (Math.tan((fovDeg * Math.PI) / 360) * aspect);
    this.cameraDistance = Math.max(framing, fitWidth);
    const [cx, cy, cz] = this.camTarget, d = this.cameraDistance;
    this.eye = [cx, cy + d * 0.84, cz + d * 0.56];
  }

  /** A point in platform coordinates → world. */
  toWorld(p: Vec3) {
    return transformPoint(this.M, p);
  }
}
