import { palette } from "@/shared/three/palette";
import { DEFAULT_FACE_COLOR } from "../core/materials";
import type { SnapKind } from "../tools/inference";

/** Studio-specific scene colours, derived from the shared palette. */
export const studioColors = {
  face: DEFAULT_FACE_COLOR,
  faceSelected: palette.wire,
  edge: "#1b2340", // edges that bound a face: dark on light faces
  edgeLoose: "#dfe5f1", // edges with no face: light on the dark ground
  edgeHover: "#4f8fc4",
  edgeSelected: palette.wire,
  edgeDimmed: "#3d4a6e", // geometry outside the group being edited
  groupEditing: palette.paper,
  gridCell: "#2c3858",
  gridSection: palette.fog,
};

/** Tool preview colours. Axis colours match the gizmo (X red, Y green, Z blue). */
export const overlayColors = {
  axisX: "#e0727b",
  axisY: "#8fdc7f",
  axisZ: "#6ab8ff",
  free: palette.paper,
  shape: palette.signal,
  aligned: palette.wire, // alignment guides' reference points
  snap: {
    endpoint: palette.signal,
    midpoint: palette.wire,
    onEdge: "#ff8f8f",
    onFace: "#b8a8ff",
    axis: palette.paper,
    ground: palette.paper,
    typed: palette.paper,
  } satisfies Record<SnapKind, string>,
};
