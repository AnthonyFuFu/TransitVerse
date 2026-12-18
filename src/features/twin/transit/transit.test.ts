import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CityIndex } from "../city/types";
import { stationArrivals, stopFor } from "./arrivals";
import { lineGroups, prepareLines, riderName } from "./lines";
import { liveTrains } from "./live";
import { simulateLine } from "./simulate";
import type { TransitFeed } from "./types";

// The real city data the page loads, so tests catch data/logic drift too.
const city = JSON.parse(
  readFileSync(new URL("../../../../public/data/twin/taipei/index.json", import.meta.url), "utf8"),
) as CityIndex;
const lines = prepareLines(city.lines);
const byId = (id: string) => lines.find((l) => l.id === id)!;
const NOW = 1_800_000_000; // a fixed instant: the simulation is a pure function of the clock

describe("lines", () => {
  it("every configured service in the data is prepared", () => {
    expect(lines.length).toBeGreaterThanOrEqual(11);
    for (const l of lines) expect(l.path.length).toBeGreaterThan(0);
  });

  it("rider names drop the branch; legend groups use them", () => {
    expect(riderName({ name: "中和新蘆線（蘆洲）" })).toBe("中和新蘆線");
    const names = lineGroups(lines).map((g) => g.name);
    expect(names.every((n) => !n.includes("（"))).toBe(true);
  });
});

describe("simulation", () => {
  it("is deterministic: everyone sees the same trains", () => {
    expect(simulateLine(byId("BL"), NOW)).toEqual(simulateLine(byId("BL"), NOW));
  });

  // Over one headway, not at one instant: short branches (新北投, 小碧潭) take
  // less time end to end than their headway, so a direction can be empty.
  it("keeps every train on its track, and both directions run within a headway", () => {
    for (const line of lines) {
      const dirs = new Set<number>();
      for (let t = NOW; t < NOW + line.config.headway; t += 10) {
        for (const train of simulateLine(line, t)) {
          expect(train.s).toBeGreaterThanOrEqual(0);
          expect(train.s).toBeLessThanOrEqual(line.path.length + 1e-6);
          dirs.add(train.dir);
        }
      }
      expect(dirs, line.id).toEqual(new Set([1, -1]));
    }
  });

  it("train ids are stable from one second to the next", () => {
    const a = new Set(simulateLine(byId("R"), NOW).map((t) => t.id));
    const b = simulateLine(byId("R"), NOW + 1).map((t) => t.id);
    expect(b.filter((id) => a.has(id)).length).toBeGreaterThan(b.length / 2);
  });
});

describe("station arrivals", () => {
  it("matches labels to each line's own spelling (台北車站 ↔ 台北)", () => {
    expect(stopFor(byId("TRA"), "台北車站")).not.toBeNull();
    expect(stopFor(byId("BL"), "台北車站")).not.toBeNull();
    expect(stopFor(byId("A"), "台北車站")).toBeNull(); // Airport MRT is labelled separately
    expect(stopFor(byId("A"), "台北車站（機捷）")).not.toBeNull();
  });

  it("Taipei Main lists metro, TRA and HSR both ways, each wait within a headway", () => {
    const rows = stationArrivals(lines, "台北車站", NOW);
    const names = new Set(rows.map((r) => r.name));
    for (const l of ["BL", "R", "TRA", "HSR"]) expect(names.has(riderName(byId(l)))).toBe(true);
    for (const r of rows) {
      expect(r.wait).toBeGreaterThanOrEqual(0);
      expect(r.wait).toBeLessThan(Math.max(...lines.map((l) => l.config.headway)));
    }
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });

  it("an unknown station has no rows", () => {
    expect(stationArrivals(lines, "不存在站", NOW)).toEqual([]);
  });
});

describe("live feed", () => {
  const feed = (tra: Extract<TransitFeed, { mode: "live" }>["tra"]): Extract<TransitFeed, { mode: "live" }> => ({
    mode: "live",
    updatedAt: new Date(NOW * 1000).toISOString(),
    tra,
    metro: [],
  });

  it("places a TRA train reported at 臺北 on the station (臺/台 spelling differs)", () => {
    const [t] = liveTrains(byId("TRA"), feed([{ trainNo: "1121", type: "區間", station: "臺北", status: 1, delayMin: 2 }]), NOW)!;
    expect(t.atStation).toBe("台北");
    expect(t.trainNo).toBe("區間 1121");
    expect(t.delayMin).toBe(2);
    expect(t.source).toBe("live");
  });

  it("lines without a live feed stay simulated (null)", () => {
    expect(liveTrains(byId("HSR"), feed([]), NOW)).toBeNull();
  });
});
