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
