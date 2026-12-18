"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { SceneLoading, Stage } from "@/shared/ui/Stage";
import { useOrbRift } from "./store/orbRiftStore";
import { ControlPanel } from "./ui/ControlPanel";
import { HitFlash, Toast } from "./ui/Feedback";
import { Hud } from "./ui/Hud";
import { LevelBanner } from "./ui/LevelBanner";
import { Minimap } from "./ui/Minimap";
import styles from "./ui/orbRift.module.css";
import { StartOverlay } from "./ui/StartOverlay";
import { TouchPad } from "./ui/TouchPad";
import { pointerTiltHandlers, useTiltKeyboard } from "./ui/useTiltControls";

const OrbRiftCanvas = dynamic(() => import("./viewer/OrbRiftCanvas"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

const dragHandlers = pointerTiltHandlers();

/** 法球裂境: tilt the platform to roll the orb through a designed maze. */
export function OrbRiftView() {
  useTiltKeyboard();
  useEffect(() => {
    useOrbRift.getState().init();
    // Leaving the page pauses nothing in particular, but stale keys must not stick.
    return () => useOrbRift.getState().input.clear();
  }, []);

  return (
    <>
      <Stage label="法球裂境：傾斜迷宮">
        <div className={styles.input} {...dragHandlers}>
          <OrbRiftCanvas />
        </div>
      </Stage>
      <LevelBanner />
      <Hud />
      <Minimap />
      <TouchPad />
      <Toast />
      <HitFlash />
      <StartOverlay />
      <ControlPanel />
    </>
  );
}
