"use client";

/**
 * Bridge between the simulation (core) and the screen: level choice, settings, designer
 * inputs, run phase and the HUD numbers. The GameSession itself is mutable and stepped by
 * the render loop; the store only holds a reference and the values React needs to show.
 */
import { create } from "zustand";
import { TiltInput } from "../core/input";
import { FREE_MODE, LEVEL_BUDGET, LEVEL_COUNT, levelSize, levelSpec } from "../core/levels";
import type { MetricKey } from "../core/maze/dcmg";
import { generateMaze, type MazeAlgo } from "../core/maze/generate";
import { defaultMetricTargets, designerSpec, presetOf, targetsFromPreset, type MetricTargets, type PresetId } from "../core/presets";
import { GameSession } from "../core/session/GameSession";
import { MAX_HP } from "../core/session/hazards";
import type { Inventory, SessionEvents } from "../core/session/types";
import { markCleared, readBest, readCleared, submitBest } from "../io/records";

/** 0 Blinn-Phong, 1 normals, 2 depth, 3 UV. */
export type ShadingMode = 0 | 1 | 2 | 3;

export type Settings = { shading: ShadingMode; fov: number; fog: boolean; mipmap: boolean; fullMap: boolean };

export type DesignerSettings = {
  algo: MazeAlgo;
  preset: PresetId;
  metrics: MetricTargets;
  budget: number;
  waypoint: boolean;
  loops: number;
  /** Cell type to mark on the design map, −1 none. */
  highlight: number;
};

export type Phase = "generating" | "ready" | "play" | "won" | "lost";

export type Outcome =
  | { kind: "won"; elapsed: number; distance: number; best: number; record: boolean; next: number | null }
  | { kind: "lost"; elapsed: number };

export type Hud = { elapsed: number; distance: number; fps: number; hp: number; inv: Inventory };

type State = {
  level: number;
  freeSize: number;
  settings: Settings;
  designer: DesignerSettings;
  session: GameSession | null;
  /** Bumps on every new maze, so views rebuild. */
  runId: number;
  phase: Phase;
  outcome: Outcome | null;
  /** Level to load when the player continues after a win. */
  pendingLevel: number | null;
  hud: Hud;
  toast: { id: number; text: string } | null;
  /** Bumps on every hit, for the red flash. */
  hitId: number;
  cleared: number[];
  best: number | null;
  panelOpen: boolean;
  /** Size of the current platform mesh, for the stats readout. */
  meshStats: { triangles: number; vertices: number } | null;
  /** Shared by keyboard, touch pad and pointer drag. */
  input: TiltInput;
};

type Actions = {
  /** Loads saved progress and builds the first maze (idempotent). */
  init(): void;
  selectLevel(level: number): void;
  setFreeSize(size: number): void;
  regenerate(autoStart?: boolean): void;
  /** Start button: start this maze, or continue to the next one after a result. */
  start(): void;
  updateSettings(patch: Partial<Settings>): void;
  updateDesigner(patch: Partial<DesignerSettings>): void;
  applyPreset(preset: PresetId): void;
  setMetric(key: MetricKey, patch: Partial<{ on: boolean; value: number }>): void;
  setHud(patch: Partial<Hud>): void;
  setPanelOpen(open: boolean): void;
  setMeshStats(stats: { triangles: number; vertices: number }): void;
};

const emptyHud = (): Hud => ({ elapsed: 0, distance: 0, fps: 0, hp: MAX_HP, inv: { helmet: 0, rod: 0 } });

/** Lets the "generating" state paint before the synchronous maze search blocks the thread. */
const PAINT_DELAY = 30;

export const useOrbRift = create<State & Actions>()((set, get) => {
  function sessionEvents(getSession: () => GameSession | null): SessionEvents {
    return {
      toast: (text) => set((s) => ({ toast: { id: (s.toast?.id ?? 0) + 1, text } })),
      damaged: () => set((s) => ({ hitId: s.hitId + 1 })),
      vitals: () => {
        const h = getSession()?.hazards;
        if (h) set((s) => ({ hud: { ...s.hud, hp: h.hp, inv: { ...h.inv } } }));
      },
      won: () => finish("won"),
      lost: () => finish("lost"),
    };
  }

  function finish(kind: Outcome["kind"]) {
    const { session, level, freeSize, input } = get();
    if (!session) return;
    input.clear();
    const elapsed = Math.round(session.elapsed * 10) / 10;
    if (kind === "lost") {
      set({ phase: "lost", outcome: { kind, elapsed } });
      return;
    }
    const size = level === FREE_MODE ? freeSize : levelSize(level);
    const { record, best } = submitBest(level, size, elapsed);
    const next = level === FREE_MODE ? null : (level + 1) % LEVEL_COUNT;
    set({
      phase: "won",
      outcome: { kind, elapsed, distance: session.distance, best, record, next },
      pendingLevel: next,
      cleared: level === FREE_MODE ? get().cleared : markCleared(level),
      best,
    });
  }

  function buildRun(autoStart: boolean) {
    set({ phase: "generating", toast: null });
    setTimeout(() => {
      const { level, freeSize, designer } = get();
      const free = level === FREE_MODE, size = free ? freeSize : levelSize(level);
      const design = generateMaze({
        size,
        spec: free ? designerSpec(size, size, designer.preset, designer.metrics, designer.waypoint) : levelSpec(level),
        algo: free ? designer.algo : "dc",
        budget: free ? designer.budget : LEVEL_BUDGET,
        loops: free ? designer.loops : 0,
      });
      let session: GameSession | null = null;
      session = new GameSession(design, level, sessionEvents(() => session));
      if (autoStart) session.start();
      set((s) => ({
        session,
        runId: s.runId + 1,
        phase: autoStart ? "play" : "ready",
        outcome: null,
        hud: emptyHud(),
        best: readBest(level, size),
      }));
    }, PAINT_DELAY);
  }

  return {
    level: 0,
    freeSize: 10,
    settings: { shading: 0, fov: 70, fog: true, mipmap: true, fullMap: false },
    designer: { algo: "dc", preset: "balanced", metrics: defaultMetricTargets(), budget: 1000, waypoint: false, loops: 0, highlight: -1 },
    session: null,
    runId: 0,
    phase: "generating",
    outcome: null,
    pendingLevel: null,
    hud: emptyHud(),
    toast: null,
    hitId: 0,
    cleared: [],
    best: null,
    panelOpen: false,
    meshStats: null,
    input: new TiltInput(),

    init() {
      if (get().runId > 0 || get().session) return;
      set({ cleared: readCleared() });
      buildRun(false);
    },

    selectLevel(level) {
      set({ level, pendingLevel: null });
      buildRun(false);
    },

    setFreeSize(freeSize) {
      set({ freeSize });
      if (get().level === FREE_MODE) buildRun(false);
    },

    regenerate(autoStart = false) {
      buildRun(autoStart);
    },

    start() {
      const { phase, session, pendingLevel } = get();
      if (phase === "generating") return;
      if (phase === "ready" && session) {
        session.start();
        set({ phase: "play" });
        return;
      }
      if (pendingLevel != null) set({ level: pendingLevel, pendingLevel: null });
      buildRun(true);
    },

    updateSettings(patch) {
      set((s) => ({ settings: { ...s.settings, ...patch } }));
    },

    updateDesigner(patch) {
      set((s) => ({ designer: { ...s.designer, ...patch } }));
    },

    applyPreset(preset) {
      const p = presetOf(preset);
      set((s) => ({
        designer: {
          ...s.designer,
          preset,
          metrics: targetsFromPreset(preset, s.designer.metrics),
          waypoint: p.targets ? Boolean(p.waypoint) : s.designer.waypoint,
        },
      }));
      if (get().level === FREE_MODE) buildRun(false);
    },

    setMetric(key, patch) {
      set((s) => ({
        designer: { ...s.designer, preset: "custom", metrics: { ...s.designer.metrics, [key]: { ...s.designer.metrics[key], ...patch } } },
      }));
    },

    setHud(patch) {
      set((s) => ({ hud: { ...s.hud, ...patch } }));
    },

    setPanelOpen(panelOpen) {
      set({ panelOpen });
    },

    setMeshStats(meshStats) {
      set({ meshStats });
    },
  };
});
