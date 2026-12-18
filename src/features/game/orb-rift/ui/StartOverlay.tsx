"use client";

import { GlassButton, GlassPanel } from "@/shared/ui/Glass";
import { FREE_MODE, JUMP_START, levelCode, levelName, TRAP_START } from "../core/levels";
import { useOrbRift, type Outcome } from "../store/orbRiftStore";
import styles from "./orbRift.module.css";

function Rules({ level }: { level: number }) {
  return (
    <ul>
      <li>
        <kbd>W A S D</kbd>／方向鍵或拖曳畫面傾斜平台，把法球滾進青色法陣。
      </li>
      <li>綠色加速陣：速度 ×1.3。</li>
      {level >= JUMP_START || level === FREE_MODE ? (
        <li>跳躍台：站上去往箭頭方向傾斜就會起跳。金色越過坑洞；青色越過牆，可能是捷徑也可能是誘餌。</li>
      ) : null}
      {level >= TRAP_START ? <li>紅色影子＝落石（−1），藍色離子場＝落雷（−2）；愛心回血，頭盔、避雷針各擋一次。</li> : null}
    </ul>
  );
}

function resultText(o: Outcome, level: number) {
  if (o.kind === "lost")
    return {
      title: "法球碎裂了",
      body: `撐了 ${o.elapsed.toFixed(1)} 秒。看到紅色影子就離開那一格；藍色離子場範圍比較大，要提早閃。頭盔和避雷針各能擋一次。`,
      button: `重新挑戰 ${levelCode(level)}`,
    };
  const best = o.record ? "　新紀錄！" : `（最佳 ${o.best.toFixed(1)} 秒）`;
  if (level === FREE_MODE)
    return { title: "抵達出口！", body: `用時 ${o.elapsed.toFixed(1)} 秒，滾了 ${o.distance.toFixed(0)} 公尺。${best}`, button: "下一座迷宮" };
  const next = o.next ? `　下一關：${levelCode(o.next)} ${levelName(o.next)}` : "　全部 30 關完成！";
  return { title: `${levelCode(level)} 通關！`, body: `用時 ${o.elapsed.toFixed(1)} 秒${best}${next}`, button: o.next ? `前往 ${levelCode(o.next)}` : "回到 1-1" };
}

/** Start card before a run, result card after it. Hidden while playing. */
export function StartOverlay() {
  const phase = useOrbRift((s) => s.phase);
  const outcome = useOrbRift((s) => s.outcome);
  const level = useOrbRift((s) => s.session?.level ?? s.level);
  const start = useOrbRift((s) => s.start);
  if (phase === "play") return null;

  if (phase === "generating")
    return (
      <div className={styles.overlayLayer}>
        <p className={styles.generating} role="status">
          正在依設計目標生成迷宮…
        </p>
      </div>
    );

  const result = outcome ? resultText(outcome, level) : null;
  const title = result?.title ?? (level === FREE_MODE ? "法球裂境" : `${levelCode(level)}　${levelName(level)}`);

  return (
    <div className={styles.overlayLayer}>
      <GlassPanel level={3} className={styles.overlay} role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {result ? <p>{result.body}</p> : <Rules level={level} />}
        <GlassButton variant="signal" onClick={start} autoFocus>
          {result?.button ?? "開始"}
        </GlassButton>
      </GlassPanel>
    </div>
  );
}
