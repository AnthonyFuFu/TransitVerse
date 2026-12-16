import type { ModelDoc, Vec3 } from "../core/types";
import { same } from "../core/vec";
import { infer, type Snap } from "./inference";
import type { Pick } from "./types";

/*
 * Point tracking, as in SketchUp: an endpoint or midpoint you hover becomes an
 * alignment reference for a while, even after the pointer has moved far away.
 */
const MAX_TRACKED = 4;
let tracked: Vec3[] = [];

export function clearTracking() {
  tracked = [];
}

export function trackedPoints(): readonly Vec3[] {
  return tracked;
}

/** `infer` with tracked references; hovering an endpoint or midpoint tracks it. */
export function inferTracked(doc: ModelDoc, pick: Pick, options: Parameters<typeof infer>[2] = {}): Snap | null {
  const snap = infer(doc, pick, { ...options, tracked });
  if (snap && (snap.kind === "endpoint" || snap.kind === "midpoint")) {
    tracked = [snap.point, ...tracked.filter((p) => !same(p, snap.point))].slice(0, MAX_TRACKED);
  }
  return snap;
}
