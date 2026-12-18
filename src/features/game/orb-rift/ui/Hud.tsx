"use client";

import { glassClass } from "@/shared/ui/Glass";
import { MAX_HP } from "../core/session/hazards";
import { useOrbRift } from "../store/orbRiftStore";
import styles from "./orbRift.module.css";

/** Time and frame rate; hearts and shields once traps are on. */
export function Hud() {
  const hud = useOrbRift((s) => s.hud);
  const traps = useOrbRift((s) => Boolean(s.session?.hazards.cfg));

  return (
    <div className={`${glassClass(1)} ${styles.hud}`}>
      <div>
        <span className={styles.time}>{hud.elapsed.toFixed(1)}</span> 秒　{hud.fps ? `${hud.fps} fps` : "— fps"}
      </div>
      {traps ? (
        <>
          <div className={styles.hearts} aria-label={`生命 ${hud.hp} / ${MAX_HP}`}>
            {Array.from({ length: MAX_HP }, (_, i) => (
              <span key={i} className={i < hud.hp ? styles.heart : styles.heartEmpty} aria-hidden>
                ❤
              </span>
            ))}
          </div>
          <div className={styles.items}>
            ⛑ 頭盔 ×{hud.inv.helmet}　⚡ 避雷針 ×{hud.inv.rod}
          </div>
        </>
      ) : null}
    </div>
  );
}
