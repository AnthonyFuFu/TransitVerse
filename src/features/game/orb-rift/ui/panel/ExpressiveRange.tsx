"use client";

import { useEffect, useRef, useState } from "react";
import { GlassButton } from "@/shared/ui/Glass";
import { expressiveRange, RANGE_BINS, type RangeHistogram, type RangeSet } from "../../core/maze/expressive";
import { METRIC_LABEL } from "../../core/presets";
import styles from "../orbRift.module.css";
import { DESIGN_COLORS as C } from "./designColors";

const COUNT = 1000;
const S = 300;
const AXIS = 34;

/** Log-scaled heatmap of one metric pair. */
function drawHistogram(ctx: CanvasRenderingContext2D, h: RangeHistogram) {
  const B = RANGE_BINS, P = (S - AXIS - 8) / B;
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = C.line;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(AXIS, 8, B * P, B * P);
  for (let j = 0; j < B; j++)
    for (let i = 0; i < B; i++) {
      const v = h.bins[j * B + i];
      if (!v) continue;
      ctx.globalAlpha = 0.18 + (0.82 * Math.log(1 + v)) / Math.log(1 + h.max);
      ctx.fillStyle = C.forward;
      ctx.fillRect(AXIS + i * P + 1, 8 + (B - 1 - j) * P + 1, P - 2, P - 2);
    }
  ctx.globalAlpha = 1;
  ctx.fillStyle = C.muted;
  ctx.font = "12px system-ui, sans-serif";
  for (const t of [0, 0.5, 1]) {
    const label = `${t * 100}%`;
    ctx.textAlign = t === 1 ? "right" : "center";
    ctx.fillText(label, AXIS + t * B * P, S - 12);
    ctx.textAlign = "right";
    ctx.fillText(label, AXIS - 4, 8 + (1 - t) * B * P + 4);
  }
}

function Histogram({ h, name }: { h: RangeHistogram; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) drawHistogram(ctx, h);
  }, [h]);
  return (
    <figure>
      <figcaption>
        {name}
        <br />
        x：{METRIC_LABEL[h.x]}　y：{METRIC_LABEL[h.y]}
      </figcaption>
      <canvas ref={canvas} width={S} height={S} role="img" aria-label={`${name}：${METRIC_LABEL[h.x]}對${METRIC_LABEL[h.y]}的分佈`} />
    </figure>
  );
}

/** Generates 1000 mazes per algorithm on demand and compares where they land. */
export function ExpressiveRange({ size }: { size: number }) {
  const [sets, setSets] = useState<RangeSet[] | null>(null);
  const [busy, setBusy] = useState(false);

  const run = () => {
    setBusy(true);
    // Let the busy label paint before the synchronous batch.
    setTimeout(() => {
      setSets(expressiveRange(size, COUNT));
      setBusy(false);
    }, 30);
  };

  return (
    <>
      <GlassButton onClick={run} disabled={busy}>
        {busy ? "計算中…" : `${sets ? "重新計算" : "計算"}表現範圍（兩種演算法各 ${COUNT} 座）`}
      </GlassButton>
      {sets ? (
        <>
          <div className={styles.range}>
            {sets[0].histograms.map((_, a) => sets.map((s) => <Histogram key={`${a}-${s.name}`} h={s.histograms[a]} name={s.name} />))}
          </div>
          <p className={styles.note}>
            {size}×{size} 迷宮各 {COUNT} 座。在「直線格 × 死路端點」平面的 {RANGE_BINS * RANGE_BINS} 個區間中，深度優先回溯只落在 {sets[0].coverage}{" "}
            格，設計導向生成器涵蓋 {sets[1].coverage} 格：參數化的生成器能到達更大的設計空間，再從中挑出最接近目標的一座。
          </p>
        </>
      ) : null}
    </>
  );
}
