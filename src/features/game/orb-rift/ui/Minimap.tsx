"use client";

import { useEffect, useRef } from "react";
import { useOrbRift } from "../store/orbRiftStore";
import { drawMinimap } from "./drawMinimap";
import styles from "./orbRift.module.css";

const SIZE = 180;
const INTERVAL_MS = 100;

/** Redrawn ten times a second from the live session (outside React rendering). */
export function Minimap() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const id = setInterval(() => {
      const { session, settings } = useOrbRift.getState();
      if (session) drawMinimap(ctx, SIZE, session, settings.fullMap);
    }, INTERVAL_MS);
    return () => clearInterval(id);
  }, []);

  return <canvas ref={canvas} className={styles.minimap} width={SIZE} height={SIZE} aria-label="小地圖（M 鍵切換全圖）" role="img" />;
}
