/** One train on the map. `s` is the distance along its line's track (m). */
export type TrainState = {
  id: string;
  lineId: string;
  /** +1: moving towards increasing s; −1: the other way. */
  dir: 1 | -1;
  s: number;
  /** Stopped at a station (name), or running towards the next one. */
  atStation: string | null;
  nextStation: string | null;
  /** Direction label, e.g. "往南港展覽館". */
  towards: string;
  /** e.g. "區間 1121" for live TRA data; null for simulated trains. */
  trainNo: string | null;
  delayMin: number | null;
  source: "simulated" | "live";
};

/*
 * What /api/transit returns. Produced on the server (server/tdx.ts), read by
 * the client: defined here so client code never imports the server module.
 */
export type TraLive = { trainNo: string; type: string; station: string; status: 0 | 1 | 2; delayMin: number };
export type MetroLive = { line: string; station: string; stationName: string; destination: string; etaSec: number };
export type TransitFeed =
  | {
    mode: "simulated";
    reason: "no-key" | "error" | "static";
    message?: string;
  }
  | {
    mode: "live";
    updatedAt: string;
    tra: TraLive[];
    metro: MetroLive[];
  };
