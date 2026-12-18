"use client";

import { Fragment } from "react";
import { GlassButton } from "@/shared/ui/Glass";
import { FREE_MODE } from "../../core/levels";
import { METRIC_KEYS, PATH_METRIC_COUNT } from "../../core/maze/dcmg";
import type { MazeAlgo } from "../../core/maze/generate";
import { METRIC_LABEL, PRESET_IDS, presetOf, type PresetId } from "../../core/presets";
import { useOrbRift } from "../../store/orbRiftStore";
import styles from "../orbRift.module.css";
import { DesignMap } from "./DesignMap";
import { DEAD_END_COLORS, DESIGN_COLORS } from "./designColors";
import { ExpressiveRange } from "./ExpressiveRange";
import { MetricTables } from "./MetricTables";

const BUDGETS = [200, 600, 1000];
const HIGHLIGHTS = [
  { value: -1, label: "不標示格子型態" },
  { value: 2, label: "轉彎" },
  { value: 1, label: "直線" },
  { value: 3, label: "T 字岔路" },
  { value: 4, label: "十字路口" },
  { value: 0, label: "死路端點" },
];

/**
 * Design targets for free mode, and the analysis of the current maze. Generating from
 * here switches to free mode.
 */
export function DesignerPanel() {
  const d = useOrbRift((s) => s.designer);
  const level = useOrbRift((s) => s.level);
  const freeSize = useOrbRift((s) => s.freeSize);
  const design = useOrbRift((s) => s.session?.design ?? null);
  const { updateDesigner, applyPreset, setMetric, selectLevel, regenerate } = useOrbRift.getState();

  const generate = () => (level === FREE_MODE ? regenerate() : selectLevel(FREE_MODE));

  return (
    <>
      <p className={styles.note}>指定想要的迷宮性質：先產生解答路徑，把它當成硬性約束長出整座迷宮，再從大量候選中挑出與目標誤差（ADV）最小的一座。</p>

      <label className={styles.field}>
        <span>生成演算法</span>
        <select value={d.algo} onChange={(e) => updateDesigner({ algo: e.target.value as MazeAlgo })}>
          <option value="dc">設計導向生成</option>
          <option value="dfs">深度優先回溯（對照）</option>
        </select>
      </label>

      <label className={styles.field}>
        <span>設計預設（高階屬性 → 基本指標）</span>
        <select value={d.preset} onChange={(e) => applyPreset(e.target.value as PresetId)}>
          {PRESET_IDS.map((id) => (
            <option key={id} value={id}>
              {presetOf(id).name}
            </option>
          ))}
        </select>
        <span>{presetOf(d.preset).description}</span>
      </label>

      <div className={styles.targets}>
        {METRIC_KEYS.map((k, i) => (
          <Fragment key={k}>
            {i === 0 ? <div className={styles.group}>解答路徑</div> : null}
            {i === PATH_METRIC_COUNT ? <div className={styles.group}>整座迷宮（以理論上限正規化）</div> : null}
            <label>
              <input type="checkbox" checked={d.metrics[k].on} onChange={(e) => setMetric(k, { on: e.target.checked })} />
              {METRIC_LABEL[k]}
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={d.metrics[k].value}
              disabled={!d.metrics[k].on}
              aria-label={`${METRIC_LABEL[k]}目標`}
              onChange={(e) => setMetric(k, { value: Number(e.target.value) })}
            />
            <output>{d.metrics[k].value}%</output>
          </Fragment>
        ))}
      </div>

      <label className={styles.field}>
        <span>候選迷宮數</span>
        <select value={d.budget} onChange={(e) => updateDesigner({ budget: Number(e.target.value) })}>
          {BUDGETS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </label>

      <label className={styles.check}>
        <input type="checkbox" checked={d.waypoint} onChange={(e) => updateDesigner({ waypoint: e.target.checked })} />
        硬性約束：解答路徑必經最下排中央
      </label>

      <label className={styles.field}>
        <span>輸出後處理：加入迴圈 {d.loops} 處</span>
        <input type="range" min={0} max={10} value={d.loops} onChange={(e) => updateDesigner({ loops: Number(e.target.value) })} />
      </label>

      <GlassButton variant="signal" onClick={generate}>
        依設計產生迷宮
      </GlassButton>

      {design ? (
        <>
          <div className={styles.kpi}>
            <div>
              ADV（越小越好）<b>{design.adv.toFixed(3)}</b>
            </div>
            <div>
              候選數<b>{design.evals}</b>
            </div>
            <div>
              生成時間<b>{design.ms.toFixed(0)} ms</b>
            </div>
            <div>
              解答路徑<b>{design.met.L} 步</b>
            </div>
          </div>
          <DesignMap design={design} highlight={d.highlight} />
          <div className={styles.legend}>
            <span>
              <i style={{ background: DESIGN_COLORS.ink }} />
              解答路徑（細線為牆）
            </span>
            <span>
              <i style={{ background: DEAD_END_COLORS[1] }} />
              前向死巷
            </span>
            <span>
              <i style={{ background: DEAD_END_COLORS[2] }} />
              後向死巷
            </span>
            <span>
              <i style={{ background: DEAD_END_COLORS[3] }} />
              凹室
            </span>
          </div>
          <label className={styles.field}>
            <span>在設計圖上標示</span>
            <select value={d.highlight} onChange={(e) => updateDesigner({ highlight: Number(e.target.value) })}>
              {HIGHLIGHTS.map((h) => (
                <option key={h.value} value={h.value}>
                  {h.label}
                </option>
              ))}
            </select>
          </label>
          <MetricTables design={design} />
        </>
      ) : null}

      <ExpressiveRange size={level === FREE_MODE ? freeSize : (design?.C ?? freeSize)} />
    </>
  );
}
