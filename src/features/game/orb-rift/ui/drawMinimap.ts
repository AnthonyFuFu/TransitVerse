/** Minimap: explored cells (or all with `full`), exit, boost pads, pickups, incoming hazards, ball. */
import type { GameSession } from "../core/session/GameSession";

const COLOR = {
  wall: "#6f7f70",
  floor: "#1c231e",
  exit: "#4dff9a",
  pad: "#a8ff4a",
  heart: "#ff4d6a",
  helmet: "#ffc861",
  rod: "#7fc4ff",
  rock: "#ff5a3c",
  bolt: "#9fd4ff",
  ball: "#e8eef5",
} as const;

export function drawMinimap(c: CanvasRenderingContext2D, size: number, s: GameSession, full: boolean) {
  const { g, W, seen, exit, layout } = s, u = size / W, at = (v: number) => layout.indexAt(v);
  const visible = (x: number, z: number) => full || seen[z][x] === 1;
  const dot = (x: number, z: number, r: number) => {
    c.beginPath();
    c.arc((x + 0.5) * u, (z + 0.5) * u, r, 0, Math.PI * 2);
  };
  c.clearRect(0, 0, size, size);
  for (let z = 0; z < W; z++)
    for (let x = 0; x < W; x++) {
      if (!visible(x, z)) continue;
      c.fillStyle = g[z][x] ? COLOR.wall : COLOR.floor;
      c.fillRect(x * u, z * u, u + 0.5, u + 0.5);
    }
  if (visible(exit[0], exit[1])) {
    c.fillStyle = COLOR.exit;
    c.fillRect(exit[0] * u + u * 0.2, exit[1] * u + u * 0.2, u * 0.6, u * 0.6);
  }
  c.fillStyle = COLOR.pad;
  for (const p of s.boosts.list) {
    const x = at(p.x), z = at(p.z);
    if (visible(x, z)) c.fillRect(x * u + u * 0.15, z * u + u * 0.15, u * 0.7, u * 0.7);
  }
  for (const p of s.hazards.picks) {
    const x = at(p.x), z = at(p.z);
    if (p.got || !visible(x, z)) continue;
    c.fillStyle = COLOR[p.k];
    dot(x, z, Math.max(u * 0.35, 2.5));
    c.fill();
  }
  c.lineWidth = 2;
  for (const h of s.hazards.active) {
    if (h.hit) continue;
    c.strokeStyle = COLOR[h.type];
    dot(at(h.x), at(h.z), Math.max(u * 0.8, 4));
    c.stroke();
  }
  c.fillStyle = COLOR.ball;
  dot(at(s.ball.x), at(s.ball.z), Math.max(u * 0.45, 3));
  c.fill();
}
