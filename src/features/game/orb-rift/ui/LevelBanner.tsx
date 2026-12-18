"use client";

import { FREE_MODE, levelCode, levelName, WORLDS, worldIndex } from "../core/levels";
import { useOrbRift } from "../store/orbRiftStore";
import styles from "./orbRift.module.css";

/** Level code, world name and world progress, centred at the top. */
export function LevelBanner() {
  const level = useOrbRift((s) => s.session?.level ?? null);
  if (level == null) return null;
  if (level === FREE_MODE)
    return (
      <div className={styles.banner}>
        <b>自由</b>
        <span>設計器模式</span>
      </div>
    );
  const w = worldIndex(level);
  return (
    <div className={styles.banner}>
      <b>{levelCode(level)}</b>
      <span>{levelName(level)}</span>
      <i aria-label={`第 ${w + 1} 個世界，共 ${WORLDS.length} 個`}>{"◆".repeat(w + 1) + "◇".repeat(WORLDS.length - 1 - w)}</i>
    </div>
  );
}
