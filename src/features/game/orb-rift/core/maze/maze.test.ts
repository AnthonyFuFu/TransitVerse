import { describe, expect, it } from "vitest";
import { LEVEL_BUDGET, LEVEL_COUNT, levelSize, levelSpec } from "../levels";
import { xorshift } from "../random";
import { generateMaze, type MazeRequest } from "./generate";
import { bfs } from "./grid";

const levelRequest = (level: number, budget = LEVEL_BUDGET): MazeRequest => ({
  size: levelSize(level),
  spec: levelSpec(level),
  algo: "dc",
  budget,
  loops: 0,
});

/** Open grid entries between cells (a perfect maze over n cells has n − 1). */
function passages(g: Uint8Array[], W: number) {
  let n = 0;
  for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) if ((x % 2) !== (z % 2) && !g[z][x]) n++;
  return n;
}

describe("maze generation", () => {
  it("is reproducible from a seed", () => {
    const a = generateMaze(levelRequest(5, 80), xorshift(42));
    const b = generateMaze(levelRequest(5, 80), xorshift(42));
    expect(a.g).toEqual(b.g);
    expect(a.path).toEqual(b.path);
  });

  it("different seeds give different mazes", () => {
    const a = generateMaze(levelRequest(5, 80), xorshift(1));
    const b = generateMaze(levelRequest(5, 80), xorshift(2));
    expect(a.g).not.toEqual(b.g);
  });

  // Every level must be solvable: the exit is reachable from the start, and
  // with no extra loops the maze is a perfect tree (exactly one route).
  it.each(Array.from({ length: LEVEL_COUNT }, (_, i) => i).filter((i) => i % 3 === 0 || i === LEVEL_COUNT - 1))(
    "level %i is a solvable perfect maze",
    (level) => {
      const m = generateMaze(levelRequest(level, 60), xorshift(level + 1));
      const [ex, ez] = m.exit;
      expect(bfs(m.g, m.W, 1, 1)[ez * m.W + ex]).toBeGreaterThan(0);
      expect(passages(m.g, m.W)).toBe(m.C * m.R - 1);
      expect(m.path[0]).toBe(0);
      expect(m.path.at(-1)).toBe(m.C * m.R - 1);
    },
  );

  it("loops open extra walls, still solvable", () => {
    const req = { ...levelRequest(9, 60), loops: 4 };
    const m = generateMaze(req, xorshift(7));
    expect(m.loops).toHaveLength(4);
    expect(passages(m.g, m.W)).toBe(m.C * m.R - 1 + 4);
    expect(bfs(m.g, m.W, 1, 1)[m.exit[1] * m.W + m.exit[0]]).toBeGreaterThan(0);
  });
});
