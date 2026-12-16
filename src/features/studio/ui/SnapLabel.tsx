"use client";

import { useEditor } from "../store/editorStore";
import styles from "./studio.module.css";

/** Inference caption ("端點", "沿 X 軸"…) that follows the cursor. */
export function SnapLabel() {
  const label = useEditor((s) => s.preview?.label);
  if (!label) return null;
  return (
    <div
      className={styles.snapLabel}
      style={{ transform: `translate(${label.screen[0] + 14}px, ${label.screen[1] + 14}px)` }}
      aria-hidden
    >
      {label.text}
    </div>
  );
}
