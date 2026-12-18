"use client";

import { useEffect, type PointerEvent } from "react";
import { TILT_KEYS } from "../core/input";
import { useOrbRift } from "../store/orbRiftStore";

const isFormField = (t: EventTarget | null) => t instanceof HTMLElement && t.matches("input, select, textarea");

/** WASD / arrows tilt while playing; M toggles the full minimap. Form fields keep their keys. */
export function useTiltKeyboard() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase(), store = useOrbRift.getState();
      if (isFormField(e.target)) return;
      if (key === "m") {
        store.updateSettings({ fullMap: !store.settings.fullMap });
        return;
      }
      if (store.phase !== "play" || !TILT_KEYS.includes(key)) return;
      store.input.press(key);
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => useOrbRift.getState().input.release(e.key.toLowerCase());
    const blur = () => useOrbRift.getState().input.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
}

/** Drag anywhere on the scene to tilt (the pointer offset from where it went down). */
export function pointerTiltHandlers() {
  const input = () => useOrbRift.getState().input;
  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (useOrbRift.getState().phase !== "play") return;
      input().beginDrag(e.pointerId, e.clientX, e.clientY);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      input().moveDrag(e.pointerId, e.clientX, e.clientY);
    },
    onPointerUp() {
      input().endDrag();
    },
    onPointerCancel() {
      input().endDrag();
    },
  };
}
