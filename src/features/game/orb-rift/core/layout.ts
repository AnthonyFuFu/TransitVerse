/**
 * World-space layout of the wall grid. Cells are 1 unit wide, walls WALL_T wide, so the
 * grid is non-uniform: X0[i] is where grid column/row i starts.
 */

/** Wall thickness (cells are 1). */
export const WALL_T = 0.3;
export const BALL_R = 0.29;
/** Maximum physical tilt (rad); the picture shows VISUAL_TILT of it. */
export const TILT_MAX = 0.27;
export const VISUAL_TILT = 0.45;
/** Fixed physics step. */
export const PHYSICS_STEP = 1 / 120;
export const CURB_H = 0.12;
export const FENCE_H = 0.7;
export const POST_H = 0.84;
export const OUTER_H = 0.92;
/** Above this width the camera follows the ball instead of framing the whole platform. */
const FOLLOW_WIDTH = 9;

export class Layout {
  /** Start coordinate of each grid line, length W + 1. */
  readonly X0: number[];
  /** Platform width in world units. */
  readonly size: number;
  /** Camera follows the ball (large mazes). */
  readonly follow: boolean;

  constructor(readonly W: number) {
    const X0 = [0];
    for (let i = 0; i < W; i++) X0.push(X0[i] + (i % 2 ? 1 : WALL_T));
    this.X0 = X0;
    this.size = X0[W];
    this.follow = this.size > FOLLOW_WIDTH;
  }

  /** Grid index containing world coordinate `x`. */
  indexAt(x: number) {
    const p = 1 + WALL_T, k = Math.floor(x / p), r = x - k * p;
    return r < WALL_T ? 2 * k : 2 * k + 1;
  }

  /** World coordinate of the centre of cell index `i` (odd). */
  center(i: number) {
    return this.X0[i] + 0.5;
  }
}
