import type { Vec3 } from "../core/types";
import type { Axis, Snap } from "./inference";

/**
 * What a tool wants drawn while it works. Semantic only — the viewer decides
 * colours and line styles, so tools stay free of rendering concerns.
 */
export type SegmentTone = Axis | "free" | "shape";

export type ToolPreview = {
  segments?: { from: Vec3; to: Vec3; tone: SegmentTone; dashed?: boolean }[];
  polygon?: Vec3[];
  snap?: Snap | null;
  /** Caption next to the cursor, in canvas pixels. */
  label?: { text: string; screen: [number, number] } | null;
  /** A dimension tag pinned in 3D (tape measure): main text plus a smaller detail line. */
  dimension?: { at: Vec3; text: string; detail?: string } | null;
};

export type Measure = { label: string; value: string };

export const formatLength = (m: number) => `${m.toFixed(2)} 公尺`;
