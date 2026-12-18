"use client";

import { GlassButton } from "@/shared/ui/Glass";
import { FREE_MODE, FREE_SIZES, LEVEL_COUNT, levelCode, levelName } from "../../core/levels";
import { useOrbRift, type ShadingMode } from "../../store/orbRiftStore";
import styles from "../orbRift.module.css";

const SIZE_LABEL: Record<(typeof FREE_SIZES)[number], string> = { 6: "小", 10: "中", 16: "大", 24: "巨大" };
const SHADING: { mode: ShadingMode; label: string }[] = [
  { mode: 0, label: "Blinn-Phong" },
  { mode: 1, label: "法向量" },
  { mode: 2, label: "深度" },
  { mode: 3, label: "UV 座標" },
];

/** Level, free-mode size, shading mode, FOV, render toggles and stats. */
export function GameSettings() {
  const level = useOrbRift((s) => s.level);
  const freeSize = useOrbRift((s) => s.freeSize);
  const settings = useOrbRift((s) => s.settings);
  const cleared = useOrbRift((s) => s.cleared);
  const meshStats = useOrbRift((s) => s.meshStats);
  const distance = useOrbRift((s) => s.hud.distance);
  const best = useOrbRift((s) => s.best);
  const { selectLevel, setFreeSize, regenerate, updateSettings } = useOrbRift.getState();

  return (
    <>
      <label className={styles.field}>
        <span>關卡（1-1 ～ 10-3）</span>
        <select value={level} onChange={(e) => selectLevel(Number(e.target.value))}>
          <option value={FREE_MODE}>自由模式（使用迷宮設計器）</option>
          {Array.from({ length: LEVEL_COUNT }, (_, i) => (
            <option key={i} value={i}>
              {`${levelCode(i)}　${levelName(i)}${cleared.includes(i) ? "　✓" : ""}`}
            </option>
          ))}
        </select>
      </label>

      <label className={styles.field}>
        <span>迷宮大小（自由模式）</span>
        <select value={freeSize} disabled={level !== FREE_MODE} onChange={(e) => setFreeSize(Number(e.target.value))}>
          {FREE_SIZES.map((n) => (
            <option key={n} value={n}>{`${SIZE_LABEL[n]}　${n} × ${n}`}</option>
          ))}
        </select>
      </label>

      <GlassButton variant="signal" onClick={() => regenerate()}>
        產生新迷宮
      </GlassButton>

      <div className={styles.field}>
        <span>著色模式</span>
        <div className={styles.segmented} role="group" aria-label="著色模式">
          {SHADING.map((s) => (
            <button key={s.mode} type="button" aria-pressed={settings.shading === s.mode} onClick={() => updateSettings({ shading: s.mode })}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <label className={styles.field}>
        <span>視野 FOV：{settings.fov}°</span>
        <input type="range" min={45} max={110} value={settings.fov} onChange={(e) => updateSettings({ fov: Number(e.target.value) })} />
      </label>

      <div>
        <label className={styles.check}>
          <input type="checkbox" checked={settings.fog} onChange={(e) => updateSettings({ fog: e.target.checked })} />
          指數平方霧
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={settings.mipmap} onChange={(e) => updateSettings({ mipmap: e.target.checked })} />
          Mipmap 三線性過濾
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={settings.fullMap} onChange={(e) => updateSettings({ fullMap: e.target.checked })} />
          小地圖顯示全圖（M）
        </label>
      </div>

      <dl className={styles.stats}>
        <div>
          <dt>三角形</dt>
          <dd>{meshStats ? meshStats.triangles.toLocaleString() : "—"}</dd>
        </div>
        <div>
          <dt>頂點</dt>
          <dd>{meshStats ? meshStats.vertices.toLocaleString() : "—"}</dd>
        </div>
        <div>
          <dt>滾過距離</dt>
          <dd>{distance.toFixed(0)} m</dd>
        </div>
        <div>
          <dt>{level === FREE_MODE ? "本尺寸最佳" : "本關最佳"}</dt>
          <dd>{best ? `${best.toFixed(1)} s` : "—"}</dd>
        </div>
      </dl>
    </>
  );
}
