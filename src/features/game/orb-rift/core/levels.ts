/**
 * 30 levels: 10 worlds × 3 stages. Later worlds are larger, harder by design targets, and
 * more broken visually. Traps from 6-1, jumps from 3-1.
 */
import type { DesignSpec } from "./maze/dcmg";
import type { JumpConfig } from "./maze/jump";

export type RGB = [number, number, number];

type World = {
  name: string;
  fog: RGB;
  rune: RGB;
  tint: RGB;
  dmg: number;
  bolt?: number;
  rift?: number;
  ember?: number;
};

export const WORLDS: readonly World[] = [
  { name: "寧靜聖所", fog: [0.055, 0.045, 0.1], rune: [1, 0.5, 0.14], tint: [1, 1, 1], dmg: 0 },
  { name: "黃昏迴廊", fog: [0.085, 0.055, 0.085], rune: [1, 0.66, 0.2], tint: [1.05, 0.97, 0.9], dmg: 0.1 },
  { name: "星霧書庫", fog: [0.03, 0.06, 0.11], rune: [0.35, 0.8, 1], tint: [0.9, 0.97, 1.06], dmg: 0.2 },
  { name: "鏡像裂隙", fog: [0.05, 0.055, 0.08], rune: [0.72, 0.85, 1], tint: [0.95, 0.98, 1.06], dmg: 0.3 },
  { name: "紫晶漩渦", fog: [0.07, 0.03, 0.12], rune: [0.78, 0.4, 1], tint: [1, 0.92, 1.08], dmg: 0.4 },
  { name: "碎裂天穹", fog: [0.07, 0.03, 0.07], rune: [1, 0.35, 0.75], tint: [1, 0.9, 0.95], dmg: 0.5, bolt: 0.25 },
  { name: "熔火深淵", fog: [0.1, 0.035, 0.02], rune: [1, 0.42, 0.08], tint: [1.08, 0.9, 0.8], dmg: 0.62, ember: 60, bolt: 0.1 },
  { name: "血月崩塌", fog: [0.1, 0.015, 0.03], rune: [1, 0.16, 0.14], tint: [1.05, 0.85, 0.85], dmg: 0.74, bolt: 0.4, rift: 0.8, ember: 40 },
  { name: "虛空侵蝕", fog: [0.02, 0.01, 0.035], rune: [0.62, 0.25, 1], tint: [0.85, 0.8, 0.95], dmg: 0.86, bolt: 0.3, rift: 1.1, ember: 30 },
  { name: "終焉次元", fog: [0.11, 0, 0.02], rune: [1, 0.22, 0.1], tint: [1, 0.8, 0.8], dmg: 1, bolt: 0.7, rift: 1.5, ember: 90 },
];

export const LEVEL_COUNT = 30;
/** Free mode (designer) instead of a numbered level. */
export const FREE_MODE = -1;
export const FREE_SIZES = [6, 10, 16, 24] as const;
const WORLD_SIZE = [6, 7, 8, 9, 10, 11, 12, 13, 14, 16];
export const TRAP_START = 15;
export const JUMP_START = 6;
/** Candidate budget for level mazes. */
export const LEVEL_BUDGET = 600;

export const worldIndex = (level: number) => Math.floor(level / 3);
export const levelCode = (level: number) => `${worldIndex(level) + 1}-${(level % 3) + 1}`;
export const levelName = (level: number) => WORLDS[worldIndex(level)].name;
export const levelSize = (level: number) => WORLD_SIZE[worldIndex(level)];

/** Difficulty d = i/29 raises path length, decisions, turns and T-junctions linearly. */
export function levelSpec(level: number): DesignSpec {
  const d = level / (LEVEL_COUNT - 1);
  return {
    targets: { len: 0.12 + 0.43 * d, dec: 0.08 + 0.4 * d, turn: 0.3 + 0.25 * d, tj: 0.22 + 0.28 * d + (level % 3 === 2 ? 0.06 : 0) },
    regions: null,
    waypoints: [],
  };
}

export type Theme = World & {
  world: number;
  stage: number;
  /** Crack glow intensity (0 = no glowing cracks). */
  glow: number;
  bolt: number;
  ember: number;
  rift: number;
  /** Mandala spin speed. */
  spin: number;
};

export function themeOf(level: number): Theme {
  const i = Math.max(0, level), w = WORLDS[worldIndex(i)], st = i % 3, dmg = Math.min(1, w.dmg + st * 0.035);
  return {
    ...w,
    world: worldIndex(i),
    stage: st,
    dmg,
    glow: dmg > 0 ? Math.min(1, 0.35 + 0.75 * dmg) : 0,
    bolt: (w.bolt ?? 0) * (1 + st * 0.3),
    ember: (w.ember ?? 0) + st * 10,
    rift: w.rift ? w.rift + st * 0.15 : 0,
    spin: 0.12 + dmg * 0.3 + st * 0.04,
  };
}

export type HazardTiming = { every: number; warn: number; r: number };
export type TrapConfig = { t: number; rock: HazardTiming; bolt: HazardTiming };

/** Falling rocks and lightning get more frequent with shorter warnings as levels progress. */
export function trapConfig(level: number): TrapConfig | null {
  if (level < TRAP_START) return null;
  const t = (level - TRAP_START) / (LEVEL_COUNT - 1 - TRAP_START);
  return { t, rock: { every: 4.4 - 3 * t, warn: 2.3 - 0.9 * t, r: 0.55 }, bolt: { every: 8 - 5.2 * t, warn: 2.7 - 1 * t, r: 0.8 } };
}

export function jumpConfig(level: number, size: number): JumpConfig | null {
  if (level === FREE_MODE) return size >= 8 ? { must: 1, short: 1, decoy: 1, rho: 0.75, gmin: 3 } : null;
  if (level < JUMP_START) return null;
  const i = level;
  return {
    must: 1 + Number(i >= 15) + Number(i >= 24),
    short: i >= 9 ? 1 + Number(i >= 21) : 0,
    decoy: i >= 12 ? 1 + Number(i >= 24) : 0,
    rho: 0.75,
    gmin: 3,
  };
}
