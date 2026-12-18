/**
 * Traps and pickups (from 6-1).
 * Falling rock: a growing red shadow, then −1. Lightning: a brightening ion field, then −2.
 * Pickups: heart +1, helmet blocks one rock, lightning rod blocks one bolt.
 * Warning intensity is p = t / warn; impact is judged by distance to the ball centre.
 */
import { BALL_R } from "../layout";
import type { TrapConfig, HazardTiming } from "../levels";
import { openDegree } from "../maze/grid";
import { weightedIndex } from "../random";
import type { Arena, CellSet } from "./arena";
import { radialBurst } from "./particles";
import type { Hazard, HazardType, Inventory, Pick, PickKind } from "./types";

export const MAX_HP = 3;
const PICK_RADIUS = 0.45;
/** Seconds a hazard stays drawn after impact. */
const AFTERMATH: Record<HazardType, number> = { rock: 0.9, bolt: 1.8 };
const DAMAGE: Record<HazardType, number> = { rock: 1, bolt: 2 };
const PICK_COLOR = { heart: [1.6, 0.3, 0.4], helmet: [1.6, 1.2, 0.4], rod: [0.6, 0.9, 1.6] } as const;

export class Hazards {
  readonly active: Hazard[] = [];
  readonly picks: Pick[] = [];
  hp = MAX_HP;
  inv: Inventory = { helmet: 0, rod: 0 };
  /** Invulnerability after a hit (the ball blinks). */
  invul = 0;
  private timer: Record<HazardType, number> = { rock: 3, bolt: 5.5 };

  constructor(private readonly arena: Arena, readonly cfg: TrapConfig | null, reserved: CellSet) {
    if (cfg) this.placePickups(cfg, reserved);
  }

  /** Pickups go on cells away from the start, dead ends weighted ×3. */
  private placePickups(cfg: TrapConfig, reserved: CellSet) {
    const { g, W, exit, layout } = this.arena;
    const cand: { x: number; z: number; w: number }[] = [];
    for (let z = 1; z < W; z += 2)
      for (let x = 1; x < W; x += 2) {
        if (x + z < 6 || (x === exit[0] && z === exit[1]) || reserved.has(z * W + x)) continue;
        cand.push({ x, z, w: openDegree(g, x, z) === 1 ? 3 : 1 });
      }
    const kinds: PickKind[] = [
      ...Array<PickKind>(1 + Number(cfg.t > 0.35) + Number(cfg.t > 0.75)).fill("heart"),
      ...Array<PickKind>(1 + Number(cfg.t > 0.5)).fill("helmet"),
      ...Array<PickKind>(1 + Number(cfg.t > 0.5)).fill("rod"),
    ];
    for (const k of kinds) {
      if (!cand.length) break;
      const c = cand.splice(weightedIndex(cand.map((q) => q.w)), 1)[0];
      this.picks.push({ k, x: layout.center(c.x), z: layout.center(c.z), ph: Math.random() * 6, got: false });
    }
  }

  /** Cells holding a pickup. */
  pickCells() {
    const { layout, W } = this.arena;
    return new Set(this.picks.map((p) => layout.indexAt(p.z) * W + layout.indexAt(p.x)));
  }

  update(dt: number) {
    const cfg = this.cfg;
    if (!cfg) return;
    this.invul = Math.max(0, this.invul - dt);
    for (const type of ["rock", "bolt"] as const) {
      this.timer[type] -= dt;
      if (this.timer[type] <= 0) {
        this.timer[type] = cfg[type].every * (0.7 + Math.random() * 0.6);
        this.spawn(type, cfg[type]);
      }
    }
    for (let i = this.active.length - 1; i >= 0; i--) {
      const h = this.active[i];
      h.t += dt;
      if (!h.hit && h.t >= h.warn) {
        h.hit = true;
        this.impact(h);
        if (this.hp <= 0) return;
      }
      if (h.t > h.warn + AFTERMATH[h.type]) this.active.splice(i, 1);
    }
    this.collectPickups();
  }

  /** Aims ahead of the ball (62%) or near it at random, snapped to a cell. */
  private spawn(type: HazardType, c: HazardTiming) {
    const { ball, layout, W } = this.arena, lead = c.warn * 0.45;
    let tx = ball.x + ball.vx * lead, tz = ball.z + ball.vz * lead;
    if (Math.random() > 0.62) {
      tx = ball.x + (Math.random() - 0.5) * 6;
      tz = ball.z + (Math.random() - 0.5) * 6;
    }
    const clampIndex = (v: number) => {
      let i = layout.indexAt(Math.max(0, Math.min(layout.size - 0.01, v)));
      if (i % 2 === 0) i += i < W - 2 ? 1 : -1;
      return i;
    };
    this.active.push({
      type,
      x: layout.center(clampIndex(tx)) + (Math.random() - 0.5) * 0.3,
      z: layout.center(clampIndex(tz)) + (Math.random() - 0.5) * 0.3,
      warn: c.warn,
      r: c.r,
      t: 0,
      hit: false,
      rot: Math.random() * 6,
    });
  }

  private impact(h: Hazard) {
    const { ball, parts, events } = this.arena;
    const hit = Math.hypot(ball.x - h.x, ball.z - h.z) < h.r + BALL_R * 0.35 && this.invul <= 0;
    if (h.type === "rock")
      radialBurst(parts, { n: 16, x: h.x, y: 0.08, z: h.z, speed: [1, 3], vy: [0.5, 2], life: [0.5, 1], size: 0.08, color: [0.9, 0.6, 0.35] });
    else {
      this.arena.sky.flash = 1.4;
      radialBurst(parts, { n: 22, x: h.x, y: 0.1, z: h.z, speed: [1, 4], vy: [0, 3], life: [0.3, 0.7], size: 0.07, color: [0.7, 0.85, 1.6] });
    }
    if (!hit) return;
    const shield = h.type === "rock" ? "helmet" : "rod";
    if (this.inv[shield] > 0) {
      this.inv[shield]--;
      this.invul = 0.8;
      events.vitals();
      events.toast(h.type === "rock" ? "頭盔擋下了落石！" : "避雷針引開了落雷！");
      return;
    }
    this.hp = Math.max(0, this.hp - DAMAGE[h.type]);
    this.invul = 1.5;
    events.vitals();
    events.damaged();
    events.toast(`${h.type === "rock" ? "被落石砸中" : "被落雷擊中"}　−${DAMAGE[h.type]}`);
    if (this.hp <= 0) {
      this.active.length = 0;
      events.lost();
    }
  }

  private collectPickups() {
    const { ball, parts, events } = this.arena;
    for (const p of this.picks) {
      if (p.got || Math.hypot(ball.x - p.x, ball.z - p.z) > PICK_RADIUS) continue;
      if (p.k === "heart") {
        if (this.hp >= MAX_HP) continue;
        this.hp++;
        events.toast("撿到愛心，回復 1 點生命");
      } else if (p.k === "helmet") {
        this.inv.helmet++;
        events.toast("撿到頭盔：可擋下一次落石");
      } else {
        this.inv.rod++;
        events.toast("撿到避雷針：可引開一次落雷");
      }
      p.got = true;
      events.vitals();
      radialBurst(parts, { n: 12, x: p.x, y: 0.35, z: p.z, speed: [1.5, 1.5], vy: [1, 2], life: [0.6, 0.6], size: 0.07, color: [...PICK_COLOR[p.k]] });
    }
  }
}

