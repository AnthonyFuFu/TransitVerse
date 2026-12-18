/** One call from design spec to a playable wall grid, plus the analysis the designer panel shows. */
import type { Rand } from "../random";
import { adv, deadEnds, design, dfsMaze, measure, treePath, type Candidate, type DeadEnds, type DesignSpec } from "./dcmg";
import { addLoops, toGrid, type WallGrid } from "./grid";

export type MazeAlgo = "dc" | "dfs";

export type MazeRequest = {
  /** Cells per side. */
  size: number;
  spec: DesignSpec;
  algo: MazeAlgo;
  budget: number;
  loops: number;
};

export type MazeDesign = Candidate & {
  C: number;
  R: number;
  spec: DesignSpec;
  algo: MazeAlgo;
  ms: number;
  evals: number;
  de: DeadEnds;
  loops: [number, number][];
  /** Wall grid, W×W with W = 2·size + 1. */
  g: WallGrid;
  W: number;
  exit: [number, number];
};

export function generateMaze(req: MazeRequest, rand: Rand = Math.random): MazeDesign {
  const C = req.size, R = req.size, W = 2 * req.size + 1;
  let base: Candidate & { ms: number; evals: number };
  if (req.algo === "dfs") {
    const m = dfsMaze(C, R, rand), path = treePath(m, C, R, 0, C * R - 1), met = measure(m, C, R, path, req.spec.regions);
    base = { m, path, met, adv: adv(met, req.spec), ms: 0, evals: 1 };
  } else {
    const res = design(C, R, req.spec, { budget: req.budget, rand });
    base = { ...res.best, ms: res.ms, evals: res.evals };
  }
  const g = toGrid(base.m, C, R);
  const loops = addLoops(g, W, req.loops, rand);
  return { ...base, C, R, spec: req.spec, algo: req.algo, de: deadEnds(base.m, C, R, base.path), loops, g, W, exit: [W - 2, W - 2] };
}
