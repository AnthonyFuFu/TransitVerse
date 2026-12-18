"use client";

import { createContext, use } from "react";
import type { FrameState } from "./FrameState";
import type { SceneKit } from "./SceneKit";

/** Scene-wide resources and the per-frame derived state, shared by the scene's components. */
export type RiftServices = { kit: SceneKit; frame: FrameState };

export const RiftContext = createContext<RiftServices | null>(null);

export function useRift() {
  const v = use(RiftContext);
  if (!v) throw new Error("useRift must be used inside <RiftWorld>");
  return v;
}
