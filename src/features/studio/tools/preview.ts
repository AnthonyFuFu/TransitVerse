import type { Vec3 } from "../core/types";
import type { Axis, Snap } from "./inference";

/**
 * What a tool wants drawn while it works. Semantic only — the viewer decides
 * colours and line styles, so tools stay free of rendering concerns.
 */
export type SegmentTone = Axis | "free" | "shape";

export type ToolPreview = {
  segments?: { from: Vec3; to: Vec3; tone: SegmentTone }[];
  polygon?: Vec3[];
  snap?: Snap | null;
  /** Caption next to the cursor, in canvas pixels. */
  label?: { text: string; screen: [number, number] } | null;
};

export type Measure = { label: string; value: string };

export const formatLength = (m: number) => `${m.toFixed(2)} 公尺`;
