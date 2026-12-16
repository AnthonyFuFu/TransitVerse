"use client";

import { useEffect, useId, useRef, useState } from "react";
import { glassClass } from "@/shared/ui/Glass";
import { FOV_MAX, FOV_MIN, useEditor, type Projection } from "../store/editorStore";
import styles from "./studio.module.css";

const modes: { id: Projection; label: string }[] = [
  { id: "orthographic", label: "無透視" },
  { id: "perspective", label: "透視" },
];

/**
 * Projection: orthographic ("無透視": parallel lines stay parallel, sizes are true
 * at any depth) or perspective, with a field-of-view slider for how strong the
 * perspective is. The slider is a dolly zoom: the model keeps its size on screen.
 */
export function ProjectionMenu() {
  const projection = useEditor((s) => s.projection);
  const fov = useEditor((s) => s.fov);
  const setProjection = useEditor((s) => s.setProjection);
  const setFov = useEditor((s) => s.setFov);
  const viewApi = useEditor((s) => s.viewApi);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const perspective = projection === "perspective";
  return (
    <div className={styles.projection} ref={root}>
      <button
        type="button"
        className={styles.textButton}
        disabled={!viewApi}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        data-tip={open ? undefined : "投影方式  O"}
      >
        {perspective ? `透視 ${fov}°` : "無透視"}
      </button>
      {open && (
        <div id={panelId} className={`${glassClass(2)} ${styles.projectionPanel}`} role="group" aria-label="投影方式">
          <div className={styles.segmented} role="radiogroup" aria-label="投影">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={projection === m.id}
                className={styles.segment}
                onClick={() => setProjection(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
          <label className={styles.slider} data-disabled={!perspective || undefined}>
            <span className={styles.sliderHead}>
              <span>透視程度</span>
              <span className={styles.sliderValue}>{fov}°</span>
            </span>
            <input
              type="range"
              min={FOV_MIN}
              max={FOV_MAX}
              step={1}
              value={fov}
              disabled={!perspective}
              onChange={(e) => setFov(Number(e.target.value))}
              aria-valuetext={`視角 ${fov} 度`}
            />
            <span className={styles.sliderScale} aria-hidden>
              <span>弱（望遠）</span>
              <span>強（廣角）</span>
            </span>
          </label>
          <p className={styles.projectionHint}>
            {perspective ? "調整時模型大小不變，只改變遠近感" : "平行投影：遠近一樣大，適合對齊與量測"}
          </p>
        </div>
      )}
    </div>
  );
}
