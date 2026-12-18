import type { Layout } from "../layout";
import type { WallGrid } from "../maze/grid";
import type { Ball, Particle, SessionEvents, Tilt } from "./types";

/** The shared state every subsystem (physics, hazards, jumps, pads) works on. */
export interface Arena {
  readonly g: WallGrid;
  readonly W: number;
  readonly layout: Layout;
  readonly exit: readonly [number, number];
  readonly ball: Ball;
  readonly tilt: Tilt;
  readonly parts: Particle[];
  readonly events: SessionEvents;
  /** Lightning flash that lights up sky and fog; decays every frame. */
  readonly sky: { flash: number };
}

/** Cell indices (z·W + x) that must stay free of pickups and pads. */
export type CellSet = ReadonlySet<number>;
