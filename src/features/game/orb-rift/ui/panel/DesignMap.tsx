"use client";

import { useEffect, useRef } from "react";
import { CELL_TYPE } from "../../core/maze/dcmg";
import type { MazeDesign } from "../../core/maze/generate";
import styles from "../orbRift.module.css";
import { DEAD_END_COLORS, DESIGN_COLORS as C } from "./designColors";

const SIZE = 560;
const PAD = 8;

/** Top-down design view: dead-end trees by class, regions, walls, solution path, waypoints. */
function drawDesign(ctx: CanvasRenderingContext2D, D: MazeDesign, highlight: number) {
  const u = (SIZE - 2 * PAD) / D.C;
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.save();
  ctx.translate(PAD, PAD);
  for (let y = 0; y < D.R; y++)
    for (let x = 0; x < D.C; x++) {
      const k = D.de.cls[y * D.C + x];
      if (k <= 0) continue;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = DEAD_END_COLORS[k];
      ctx.fillRect(x * u + 1, y * u + 1, u - 2, u - 2);
    }
  ctx.globalAlpha = 1;
  if (D.spec.regions) {
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    for (const q of D.spec.regions) ctx.strokeRect(q.x0 * u, q.y0 * u, (q.x1 - q.x0) * u, (q.y1 - q.y0) * u);
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = C.wall;
  ctx.lineWidth = Math.max(1, u * 0.06);
  ctx.lineCap = "square";
  ctx.beginPath();
  for (let z = 0; z < D.W; z++)
    for (let x = 0; x < D.W; x++) {
      if (!D.g[z][x]) continue;
      if (z % 2 === 0 && x % 2 === 1) {
        const y = z / 2, cx = (x - 1) / 2;
        ctx.moveTo(cx * u, y * u);
        ctx.lineTo(cx * u + u, y * u);
      }
      if (x % 2 === 0 && z % 2 === 1) {
        const cx = x / 2, y = (z - 1) / 2;
        ctx.moveTo(cx * u, y * u);
        ctx.lineTo(cx * u, y * u + u);
      }
    }
  ctx.stroke();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = Math.max(2, u * 0.22);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  D.path.forEach((c, i) => {
    const x = ((c % D.C) + 0.5) * u, y = (((c / D.C) | 0) + 0.5) * u;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = C.accent;
  for (const w of D.spec.waypoints) {
    ctx.beginPath();
    ctx.arc(((w % D.C) + 0.5) * u, (((w / D.C) | 0) + 0.5) * u, u * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (highlight >= 0)
    for (let i = 0; i < D.C * D.R; i++)
      if (CELL_TYPE[D.m[i]] === highlight) ctx.fillRect(((i % D.C) + 0.32) * u, (((i / D.C) | 0) + 0.32) * u, u * 0.36, u * 0.36);
  ctx.restore();
}

export function DesignMap({ design, highlight }: { design: MazeDesign; highlight: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) drawDesign(ctx, design, highlight);
  }, [design, highlight]);
  return <canvas ref={canvas} className={styles.map} width={SIZE} height={SIZE} role="img" aria-label="迷宮設計圖：解答路徑與死巷樹分類" />;
}
