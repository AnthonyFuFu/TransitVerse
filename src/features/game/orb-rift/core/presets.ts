/** Designer presets: high-level maze qualities mapped to basic metric targets. */
import { METRIC_KEYS, type DesignSpec, type MetricKey, type Region, type RegionTargets, type Targets } from "./maze/dcmg";

export const METRIC_LABEL: Record<MetricKey, string> = {
  len: "解答路徑長度",
  pturn: "路徑轉彎比例",
  dec: "路徑決策點",
  turn: "轉彎格",
  straight: "直線格",
  tj: "T 字岔路",
  cross: "十字路口",
  term: "死路端點",
};

type Preset = {
  name: string;
  description: string;
  /** null: keep whatever the sliders say. */
  targets: Targets | null;
  regions?: { a: RegionTargets; b: RegionTargets };
  waypoint?: boolean;
};

export const PRESETS = {
  balanced: { name: "均衡", description: "轉彎、直線、岔路比例適中。", targets: { turn: 0.4, straight: 0.3, tj: 0.3 } },
  chase: {
    name: "高速直線",
    description: "長直線多、轉彎少，滾起來最快，也最容易撞牆。",
    targets: { straight: 0.55, turn: 0.2, tj: 0.25 },
  },
  agile: { name: "多轉彎", description: "幾乎每格都轉彎，需要細膩地控制傾斜。", targets: { turn: 0.65, straight: 0.05 } },
  riverHi: { name: "少量長死巷", description: "T 字岔路少、直線多，死巷又長又深。", targets: { tj: 0.12, straight: 0.4 } },
  riverLo: { name: "大量短死巷", description: "T 字岔路多，到處是一兩格的短死巷。", targets: { tj: 0.7 } },
  explore: {
    name: "探索：路徑上岔路多",
    description: "解答路徑短，但沿途一半的格子都是岔路，需要不斷做選擇。",
    targets: { tj: 0.6, dec: 0.5, len: 0.25 },
  },
  snake: { name: "長蛇：很長的解答路徑", description: "解答路徑繞遍大半座迷宮，岔路少。", targets: { len: 0.6, tj: 0.25 } },
  quadrants: {
    name: "四象限（直線／轉彎）",
    description: "左上／右下以直線為主、右上／左下以轉彎為主，以分區局部指標評分。",
    targets: {},
    regions: { a: { turn: 0.15, straight: 0.6 }, b: { turn: 0.7, straight: 0.1 } },
  },
  plumb: { name: "水管（T 字 85%）", description: "幾乎全是 T 字接頭，像水管配置謎題。", targets: { tj: 0.85 } },
  run: {
    name: "必經點",
    description: "解答路徑長度 50%、T 字 75%，並強制經過最下排中央。",
    targets: { len: 0.5, tj: 0.75 },
    waypoint: true,
  },
  custom: { name: "自訂（用下方滑桿）", description: "勾選要指定的指標並拖動滑桿；未勾選的指標不計入 ADV。", targets: null },
} satisfies Record<string, Preset>;

export type PresetId = keyof typeof PRESETS;
export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];
export const presetOf = (id: PresetId): Preset => PRESETS[id];

/** Designer slider state: per-metric on/off plus a 0–100 target. */
export type MetricTargets = Record<MetricKey, { on: boolean; value: number }>;

export function targetsFromPreset(id: PresetId, current: MetricTargets): MetricTargets {
  const t = presetOf(id).targets;
  if (!t) return current;
  return Object.fromEntries(
    METRIC_KEYS.map((k) => {
      const v = t[k];
      return [k, v == null ? { on: false, value: current[k].value } : { on: true, value: Math.round(v * 100) }];
    }),
  ) as MetricTargets;
}

export const defaultMetricTargets = (): MetricTargets =>
  targetsFromPreset("balanced", Object.fromEntries(METRIC_KEYS.map((k) => [k, { on: false, value: 30 }])) as MetricTargets);

const quads = (C: number, R: number, a: RegionTargets, b: RegionTargets): Region[] => {
  const hx = C >> 1, hy = R >> 1;
  return [
    { name: "左上", x0: 0, y0: 0, x1: hx, y1: hy, t: a },
    { name: "右上", x0: hx, y0: 0, x1: C, y1: hy, t: b },
    { name: "左下", x0: 0, y0: hy, x1: hx, y1: R, t: b },
    { name: "右下", x0: hx, y0: hy, x1: C, y1: R, t: a },
  ];
};

export function designerSpec(C: number, R: number, preset: PresetId, metrics: MetricTargets, waypoint: boolean): DesignSpec {
  const p = presetOf(preset), targets: Targets = {};
  for (const k of METRIC_KEYS) if (metrics[k].on) targets[k] = metrics[k].value / 100;
  return {
    targets,
    regions: p.regions ? quads(C, R, p.regions.a, p.regions.b) : null,
    waypoints: waypoint ? [(R - 1) * C + (C >> 1)] : [],
  };
}
