/** Colours of the design map and range charts (dark surface). */
export const DESIGN_COLORS = {
  ink: "#eef1f6",
  line: "rgba(238, 241, 246, 0.28)",
  wall: "rgba(238, 241, 246, 0.55)",
  /** Dead-end classes: forward, backward, alcove. */
  forward: "#338ced",
  backward: "#e76624",
  alcove: "#00a888",
  accent: "#ffb547",
  muted: "rgba(238, 241, 246, 0.6)",
} as const;

export const DEAD_END_COLORS = ["", DESIGN_COLORS.forward, DESIGN_COLORS.backward, DESIGN_COLORS.alcove] as const;
