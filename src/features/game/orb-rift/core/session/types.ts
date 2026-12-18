import type { RGB } from "../levels";
import type { JumpKind } from "../maze/jump";

export type Ball = {
  x: number;
  z: number;
  /** Position at the previous physics step, for interpolation. */
  px: number;
  pz: number;
  vx: number;
  vz: number;
  /** Height above the floor (jumps and falls). */
  y: number;
  /** Rolling orientation, 3×3 column-major. */
  R: number[];
  air: Flight | null;
  fall: Fall | null;
  /** Seconds before another jump can trigger. */
  cool: number;
  /** Landing spot; must be left before re-triggering a pad. */
  land: [number, number] | null;
};

/** Fixed parabola to the planned landing cell. */
export type Flight = { t: number; T: number; x0: number; z0: number; x1: number; z1: number; h: number; d: [number, number]; v: number };
export type Fall = { t: number; rx: number; rz: number };

/** Physical tilt (x, z) and the smoothed tilt shown on screen (vx, vz). */
export type Tilt = { x: number; z: number; vx: number; vz: number };

export type Particle = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; t: number; s: number; c: RGB };

export type HazardType = "rock" | "bolt";
export type Hazard = { type: HazardType; x: number; z: number; warn: number; r: number; t: number; hit: boolean; rot: number };

export type PickKind = "heart" | "helmet" | "rod";
export type Pick = { k: PickKind; x: number; z: number; ph: number; got: boolean };

export type Pad = { x: number; z: number; inside: boolean; flash: number; ph: number };

/** A jump pad in grid indices, with its world direction. */
export type JumpPad = { u: number; v: number; ux: number; uz: number; vx: number; vz: number; d: [number, number]; w: number; kind: JumpKind; ph: number; flash: number };
export type Pit = { x: number; z: number };

export type Inventory = { helmet: number; rod: number };

/** What the session tells the outside world; the store turns these into UI. */
export type SessionEvents = {
  toast(message: string): void;
  damaged(): void;
  /** hp or inventory changed. */
  vitals(): void;
  won(): void;
  lost(): void;
};
