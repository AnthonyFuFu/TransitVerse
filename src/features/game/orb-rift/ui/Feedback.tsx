"use client";

import type { CSSProperties } from "react";
import { useOrbRift } from "../store/orbRiftStore";
import styles from "./orbRift.module.css";

/** Long messages stay longer. */
const toastMs = (text: string) => (text.length > 30 ? 6000 : 2600);

/** Status line above the dock; each new message restarts its fade (keyed by id). */
export function Toast() {
  const toast = useOrbRift((s) => s.toast);
  return (
    <div role="status" aria-live="polite">
      {toast ? (
        <div key={toast.id} className={styles.toast} style={{ "--toast-ms": `${toastMs(toast.text)}ms` } as CSSProperties}>
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}

/** Red vignette when the orb is hit. */
export function HitFlash() {
  const hitId = useOrbRift((s) => s.hitId);
  return hitId ? <div key={hitId} className={styles.hit} aria-hidden /> : null;
}
